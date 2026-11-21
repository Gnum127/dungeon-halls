import { describe, expect, it, vi } from 'vitest'
import {
  EXPORT_CELL_SIZE,
  exportMapToPng,
  fitExportCellSize,
  MAX_EXPORT_AREA,
  renderToCanvas,
} from './pngExport'
import { createEmptyMap } from '../model/createEmptyMap'
import { createTerrainRegion } from '../model/regions'
import { DEFAULT_MAP_HEIGHT, DEFAULT_MAP_WIDTH } from '@/config/map.config'
import { makeFakeCtx } from '../render/testFakeCtx'
import type { Point } from '@/shared/point'

const square = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
]

describe('fitExportCellSize', () => {
  it('keeps the base scale when the map fits', () => {
    expect(fitExportCellSize(10, 10)).toBe(EXPORT_CELL_SIZE)
  })

  it('downscales the default 200×200 map so it fits the area limit', () => {
    // 200×200 при 64px = 163 Млн px > MAX_EXPORT_AREA → экспорт на 32px.
    expect(fitExportCellSize(DEFAULT_MAP_WIDTH, DEFAULT_MAP_HEIGHT)).toBe(32)
    expect(DEFAULT_MAP_WIDTH * 32 * (DEFAULT_MAP_HEIGHT * 32)).toBeLessThanOrEqual(MAX_EXPORT_AREA)
  })

  it('returns null when even the minimum scale cannot fit', () => {
    // 5000 клеток × 8px = 40000px по стороне > MAX_EXPORT_SIDE.
    expect(fitExportCellSize(5000, 5000)).toBeNull()
  })
})

describe('renderToCanvas', () => {
  it('rejects a map larger than the canvas limits before allocating', () => {
    const big = createEmptyMap(1000, 1)
    expect(() => renderToCanvas(big)).toThrow(/exceeds canvas limits/)
  })

  it('rejects the default 200×200 map at 64px (area limit — would be a black PNG)', () => {
    const { ctx } = makeFakeCtx()
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    getContext.mockImplementation(() => ctx)
    try {
      // 200×200 при 64px = 12800×12800 (163 Млн px) > MAX_EXPORT_AREA.
      expect(() => renderToCanvas(createEmptyMap(DEFAULT_MAP_WIDTH, DEFAULT_MAP_HEIGHT))).toThrow(
        /exceeds canvas limits/,
      )
    } finally {
      getContext.mockRestore()
    }
  })

  it('accepts the default 200×200 map at the fitted 32px', () => {
    const { ctx } = makeFakeCtx()
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    getContext.mockImplementation(() => ctx)
    try {
      expect(() =>
        renderToCanvas(createEmptyMap(DEFAULT_MAP_WIDTH, DEFAULT_MAP_HEIGHT), 32),
      ).not.toThrow()
    } finally {
      getContext.mockRestore()
    }
  })

  it('rejects an invalid page window', () => {
    const model = createEmptyMap(4, 4)
    expect(() =>
      renderToCanvas(model, EXPORT_CELL_SIZE, undefined, {
        page: { col: -1, row: 0, cols: 1, rows: 1 },
      }),
    ).toThrow(/col/)
  })

  it('rejects a pageSize smaller than the page window', () => {
    const model = createEmptyMap(4, 4)
    expect(() =>
      renderToCanvas(model, EXPORT_CELL_SIZE, undefined, {
        page: { col: 0, row: 0, cols: 2, rows: 2 },
        pageSize: { cols: 1, rows: 1 },
      }),
    ).toThrow(/must not be smaller/)
  })

  it('forwards the texture atlas to the offscreen render', () => {
    const { ctx, calls } = makeFakeCtx()
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    getContext.mockImplementation(() => ctx)
    try {
      const image = {} as HTMLImageElement
      const model = {
        ...createEmptyMap(4, 4),
        regions: [createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')],
      }
      renderToCanvas(model, 64, {
        tileTextures: { floor: { image, size: 64 } },
        objectTextures: {},
      })

      expect(calls.some((c) => c.op === 'drawImage' && c.args[0] === image)).toBe(true)
    } finally {
      getContext.mockRestore()
    }
  })
})

describe('exportMapToPng', () => {
  it('rejects a map that cannot fit even at the minimum scale', async () => {
    // Синтетическая сетка вне лимита карты: 5000×8 ≥ 16384 по стороне.
    const oversized = {
      ...createEmptyMap(4, 4),
      grid: { width: 5000, height: 5000, cellSize: 64 },
    }
    await expect(exportMapToPng(oversized)).rejects.toThrow(/too large/)
  })

  it('downscales a large map and resolves a blob (no black PNG)', async () => {
    const { ctx } = makeFakeCtx()
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    getContext.mockImplementation(() => ctx)

    const canvases: HTMLCanvasElement[] = []
    const realCreate = document.createElement.bind(document)
    const createElement = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = realCreate(tag)
      if (tag === 'canvas') canvases.push(element as HTMLCanvasElement)
      return element
    }) as unknown as typeof document.createElement)

    // jsdom может не иметь toBlob — подменяем только на время теста.
    const originalToBlob = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
      callback(new Blob(['png'], { type: 'image/png' }))
    }

    try {
      const blob = await exportMapToPng(createEmptyMap(DEFAULT_MAP_WIDTH, DEFAULT_MAP_HEIGHT))
      expect(blob).toBeInstanceOf(Blob)
      // 200×200 при 64px не влезает → экспорт на 32px (6400×6400).
      expect(canvases[0]?.width).toBe(DEFAULT_MAP_WIDTH * 32)
      expect(canvases[0]?.height).toBe(DEFAULT_MAP_HEIGHT * 32)
    } finally {
      HTMLCanvasElement.prototype.toBlob = originalToBlob
      createElement.mockRestore()
      getContext.mockRestore()
    }
  })
})

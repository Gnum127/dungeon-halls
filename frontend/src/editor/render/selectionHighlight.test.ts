import { describe, expect, it } from 'vitest'
import { drawDoorSelection, drawObjectSelection, drawTextSelection } from './selectionHighlight'
import { HIGHLIGHT_COLOR, HIGHLIGHT_FILL_COLOR } from './colors'
import { makeFakeCtx } from './testFakeCtx'
import { textBounds } from '../model/text'
import type { MapText } from '../model/text'
import type { Viewport } from './viewport'

const viewport: Viewport = { width: 256, height: 256, cellSize: 32, offsetX: 0, offsetY: 0 }

describe('drawObjectSelection', () => {
  it('draws the translucent fill, frame and four corner handles', () => {
    const { ctx, raw, calls } = makeFakeCtx()
    drawObjectSelection(
      ctx,
      { id: 1, kindId: 'table', x: 1, y: 2, scale: { w: 2, h: 1 }, imageId: 'table-wooden' },
      viewport,
    )

    // x=1,y=2 → screen (32,64), 2×1 cells → 64×32.
    const fill = calls.find((c) => c.op === 'fillRect' && c.fillStyle === HIGHLIGHT_FILL_COLOR)
    expect(fill?.args).toEqual([32, 64, 64, 32])

    const frame = calls.find((c) => c.op === 'strokeRect')
    // strokeRect пишется фейком со style-снимком fillStyle; цвет рамки — strokeStyle.
    expect(raw.strokeStyle).toBe(HIGHLIGHT_COLOR)
    expect(frame?.args).toEqual([32, 64, 64, 32])

    const handles = calls.filter((c) => c.op === 'fillRect' && c.fillStyle === HIGHLIGHT_COLOR)
    expect(handles).toHaveLength(4)
    // Центры квадратов — углы footprint'а (мировые → экранные).
    const size = Math.max(5, 32 * 0.16)
    const centers = handles.map((c) => ({
      x: (c.args[0] as number) + size / 2,
      y: (c.args[1] as number) + size / 2,
    }))
    for (const [cx, cy] of [
      [32, 64],
      [96, 64],
      [32, 96],
      [96, 96],
    ]) {
      expect(centers.some((c) => Math.abs(c.x - cx) < 1e-6 && Math.abs(c.y - cy) < 1e-6)).toBe(true)
    }

    // Хендл поворота — кружок над центром верхней грани (этап 35.3).
    const rotation = calls.find((c) => c.op === 'arc')
    expect(rotation?.args[0]).toBeCloseTo(2 * 32)
    expect(rotation?.args[1]).toBeCloseTo((2 - 20 / 32) * 32)
  })

  it('uses a 1×1 footprint when scale is absent', () => {
    const { ctx, calls } = makeFakeCtx()
    drawObjectSelection(
      ctx,
      { id: 2, kindId: 'chair', x: 0.5, y: 0.5, imageId: 'chair-wooden' },
      viewport,
    )

    expect(calls.find((c) => c.op === 'strokeRect')?.args).toEqual([16, 16, 32, 32])
  })
})

describe('drawDoorSelection', () => {
  it('draws a highlight strip along the a–b segment', () => {
    const { ctx, calls } = makeFakeCtx()
    drawDoorSelection(
      ctx,
      { id: 'd1', a: { x: 1, y: 1 }, b: { x: 3, y: 1 }, imageId: 'door-wooden' },
      viewport,
    )

    const move = calls.find((c) => c.op === 'moveTo')
    const line = calls.find((c) => c.op === 'lineTo')
    expect(move?.args).toEqual([32, 32])
    expect(line?.args).toEqual([96, 32])
    expect(calls.find((c) => c.op === 'stroke')?.fillStyle).toBe(HIGHLIGHT_COLOR)
  })
})

describe('drawTextSelection', () => {
  const text: MapText = {
    id: 't1',
    x: 2,
    y: 1.5,
    content: 'Hi',
    style: {
      fontSize: 32,
      fontFamily: 'sans',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
    },
  }

  it('draws a highlight frame over the approximate text bounds and an anchor marker', () => {
    const { ctx, raw, calls } = makeFakeCtx()
    drawTextSelection(ctx, text, viewport)

    const bounds = textBounds(text)
    const expectedRect = [
      bounds.x * viewport.cellSize,
      bounds.y * viewport.cellSize,
      bounds.width * viewport.cellSize,
      bounds.height * viewport.cellSize,
    ]
    const fill = calls.find((c) => c.op === 'fillRect' && c.fillStyle === HIGHLIGHT_FILL_COLOR)
    expect(fill?.args).toEqual(expectedRect)
    const frame = calls.find((c) => c.op === 'strokeRect')
    expect(frame?.args).toEqual(expectedRect)
    expect(raw.strokeStyle).toBe(HIGHLIGHT_COLOR)
    // Anchor marker: filled circle at the float anchor (no resize/rotate handles).
    const marker = calls.find((c) => c.op === 'arc')
    expect(marker?.args[0]).toBe(2 * viewport.cellSize)
    expect(marker?.args[1]).toBe(1.5 * viewport.cellSize)
    expect(calls.filter((c) => c.op === 'arc')).toHaveLength(1)
    expect(calls.filter((c) => c.op === 'fillRect')).toHaveLength(1)
  })

  it('applies the viewport offset to both frame and anchor', () => {
    const { ctx, calls } = makeFakeCtx()
    const shifted: Viewport = { ...viewport, offsetX: 10, offsetY: 20 }
    drawTextSelection(ctx, text, shifted)
    const bounds = textBounds(text)
    expect(calls.find((c) => c.op === 'strokeRect')?.args).toEqual([
      bounds.x * viewport.cellSize - 10,
      bounds.y * viewport.cellSize - 20,
      bounds.width * viewport.cellSize,
      bounds.height * viewport.cellSize,
    ])
    const marker = calls.find((c) => c.op === 'arc')
    expect(marker?.args[0]).toBe(2 * viewport.cellSize - 10)
    expect(marker?.args[1]).toBe(1.5 * viewport.cellSize - 20)
  })
})

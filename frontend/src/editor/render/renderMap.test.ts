import { describe, expect, it } from 'vitest'
import { MAX_TEXTURE_TILES_PER_REGION, renderMap } from './renderMap'
import { wallPath } from './geometry'
import { makeFakeCtx } from './testFakeCtx'
import { createTerrainRegion } from '../model/regions'
import { createWallSegment } from '../model/wallSegments'
import { OBJECT_COLORS } from '../model/objects'
import { MAP_VERSION } from '../model/types'
import {
  CANVAS_BACKGROUND_COLOR,
  DOOR_FILL_COLOR,
  EMPTY_GRID_POINT_COLOR,
  EMPTY_GRID_POINT_RADIUS_SCALE,
  GRID_LINE_COLOR,
  GRID_LINE_UNDERLAY_COLOR,
  GRID_POINT_COLOR,
  GRID_POINT_RADIUS,
  LIGHT_GLOW_COLOR,
  LIGHT_MARKER_COLOR,
  STAIRS_FILL_COLOR,
  STAIRS_OUTLINE_COLOR,
  STAIRS_STEP_COLOR,
  TEXT_FILL_COLOR,
  TEXT_OUTLINE_COLOR,
  TILE_COLORS,
  WALL_COLOR,
} from './colors'
import type { MapModel } from '../model/types'
import type { TextStyle } from '../model/text'
import type { Point } from '@/shared/point'
import { pickIndexFromCoords } from '@/shared/random'
import type { Viewport } from './viewport'

const viewport: Viewport = { width: 256, height: 256, cellSize: 32, offsetX: 0, offsetY: 0 }

const square = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
]

function baseModel(overrides: Partial<MapModel> = {}): MapModel {
  return {
    version: MAP_VERSION,
    grid: { width: 8, height: 8, cellSize: 32 },
    regions: [],
    walls: [],
    doors: [],
    stairs: [],
    objects: [],
    texts: [],
    lights: [],
    ...overrides,
  }
}

describe('renderMap', () => {
  it('paints the background first', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel(), viewport)

    expect(calls[0]).toMatchObject({ op: 'fillRect' })
    expect(calls[0].fillStyle).toBe(CANVAS_BACKGROUND_COLOR)
    expect(calls[0].args).toEqual([0, 0, 256, 256])
  })

  it('fills regions sorted by zOrder (lower layer first)', () => {
    const top = createTerrainRegion('grass', square(0, 0, 2, 2), 5, 'top')
    const bottom = createTerrainRegion('floor', square(0, 0, 3, 3), 0, 'bottom')

    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ regions: [top, bottom] }), viewport)

    const fills = calls.filter((c) => c.op === 'fill').map((c) => c.fillStyle)
    const floorIndex = fills.indexOf(TILE_COLORS.floor)
    const grassIndex = fills.indexOf(TILE_COLORS.grass)
    expect(floorIndex).toBeGreaterThanOrEqual(0)
    expect(grassIndex).toBeGreaterThan(floorIndex)
  })

  it('draws a stairs entity outline, translucent fill and step lines', () => {
    const stairs = [
      {
        id: 's1',
        polygon: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 4, y: 1 },
          { x: 0, y: 1 },
        ],
      },
    ]
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ stairs }), viewport)

    // Translucent fill distinguishes the stairs area from the coverage below.
    expect(calls.filter((c) => c.op === 'fill' && c.fillStyle === STAIRS_FILL_COLOR)).toHaveLength(
      1,
    )
    expect(calls.some((c) => c.op === 'stroke' && c.fillStyle === STAIRS_OUTLINE_COLOR)).toBe(true)
    expect(calls.some((c) => c.op === 'stroke' && c.fillStyle === STAIRS_STEP_COLOR)).toBe(true)
    expect(calls.some((c) => c.op === 'clip')).toBe(true)
    // Paint order, same as the SVG builder: fill → steps → outline.
    const fillIndex = calls.findIndex((c) => c.op === 'fill' && c.fillStyle === STAIRS_FILL_COLOR)
    const stepIndex = calls.findIndex((c) => c.op === 'stroke' && c.fillStyle === STAIRS_STEP_COLOR)
    const outlineIndex = calls.findIndex(
      (c) => c.op === 'stroke' && c.fillStyle === STAIRS_OUTLINE_COLOR,
    )
    expect(fillIndex).toBeGreaterThanOrEqual(0)
    expect(stepIndex).toBeGreaterThan(fillIndex)
    expect(outlineIndex).toBeGreaterThan(stepIndex)
    // Stairs stay an overlay: no region-colour fill for the polygon itself.
    const fills = calls.filter((c) => c.op === 'fill')
    expect(
      fills.every(
        (c) =>
          c.fillStyle === GRID_POINT_COLOR ||
          c.fillStyle === EMPTY_GRID_POINT_COLOR ||
          c.fillStyle === STAIRS_FILL_COLOR,
      ),
    ).toBe(true)
  })

  it('draws stairs before objects (layer order)', () => {
    const stairs = [
      {
        id: 's1',
        polygon: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 4, y: 1 },
          { x: 0, y: 1 },
        ],
      },
    ]
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        stairs,
        objects: [{ id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' }],
      }),
      viewport,
    )

    const stepIndex = calls.findIndex((c) => c.op === 'stroke' && c.fillStyle === STAIRS_STEP_COLOR)
    const objectFill = calls.findIndex(
      (c) => c.op === 'fill' && c.fillStyle === OBJECT_COLORS.torch,
    )
    const gridIndex = calls.findIndex((c) => c.op === 'fill' && c.fillStyle === GRID_POINT_COLOR)
    const emptyGridIndex = calls.findIndex(
      (c) => c.op === 'fill' && c.fillStyle === EMPTY_GRID_POINT_COLOR,
    )
    expect(stepIndex).toBeGreaterThanOrEqual(0)
    expect(gridIndex).toBeGreaterThan(stepIndex)
    expect(objectFill).toBeGreaterThan(stepIndex)
    expect(objectFill).toBeGreaterThan(gridIndex)
    expect(emptyGridIndex).toBeGreaterThanOrEqual(0)
    // Объекты рисуются ПОВЕРХ точечной сетки (в т.ч. свободного поля).
    expect(objectFill).toBeGreaterThan(emptyGridIndex)
  })

  it('draws the point grid: bright on covered cells, dim on free field', () => {
    const empty = makeFakeCtx()
    renderMap(empty.ctx, baseModel(), viewport)
    // No coverage → no bright points, but the free field is fully dotted.
    expect(empty.calls.some((c) => c.op === 'fill' && c.fillStyle === GRID_POINT_COLOR)).toBe(false)
    // 8×8 cells → 9×9 = 81 free lattice corners.
    expect(
      empty.calls.filter((c) => c.op === 'fill' && c.fillStyle === EMPTY_GRID_POINT_COLOR),
    ).toHaveLength(81)

    const region = createTerrainRegion('floor', square(0, 0, 2, 2), 0, 'r')
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ regions: [region] }), viewport)
    const dots = calls.filter((c) => c.op === 'fill' && c.fillStyle === GRID_POINT_COLOR)
    // A 2×2 covered block shares lattice corners → 3×3 = 9 unique bright points.
    expect(dots).toHaveLength(9)
    // The remaining corners stay dim.
    const emptyDots = calls.filter((c) => c.op === 'fill' && c.fillStyle === EMPTY_GRID_POINT_COLOR)
    expect(emptyDots).toHaveLength(81 - 9)
    expect(calls.filter((c) => c.op === 'arc')).toHaveLength(81)

    // Bright points are full size, free-field points are smaller (spec 20.1).
    const brightArcs = calls.filter((c) => c.op === 'arc' && c.fillStyle === GRID_POINT_COLOR)
    expect(brightArcs.every((c) => c.args[2] === GRID_POINT_RADIUS)).toBe(true)
    const emptyArcs = calls.filter((c) => c.op === 'arc' && c.fillStyle === EMPTY_GRID_POINT_COLOR)
    expect(
      emptyArcs.every((c) => c.args[2] === GRID_POINT_RADIUS * EMPTY_GRID_POINT_RADIUS_SCALE),
    ).toBe(true)
  })

  it('draws grid lines (white underlay under the dark line) before points', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel(), viewport)

    const underlayIndex = calls.findIndex(
      (c) => c.op === 'stroke' && c.fillStyle === GRID_LINE_UNDERLAY_COLOR,
    )
    const darkIndex = calls.findIndex((c) => c.op === 'stroke' && c.fillStyle === GRID_LINE_COLOR)
    const firstPointIndex = calls.findIndex((c) => c.op === 'arc')

    // Подложка под тёмной линией; обе — до точек сетки (линии поверх текстур,
    // под точками/объектами).
    expect(underlayIndex).toBeGreaterThanOrEqual(0)
    expect(darkIndex).toBeGreaterThan(underlayIndex)
    expect(firstPointIndex).toBeGreaterThan(darkIndex)
  })

  it('draws a wall in a single pass with the wall color', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ],
      { thickness: 0.5, id: 'w1' },
    )
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ walls: [wall] }), viewport)

    const wallStrokes = calls.filter((c) => c.op === 'stroke' && c.fillStyle === WALL_COLOR)
    expect(wallStrokes).toHaveLength(1)
  })

  it('cuts the wall into two runs around a door opening', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ],
      { id: 'w1' },
    )
    const door = { id: 'd1', a: { x: 1.5, y: 0 }, b: { x: 2.5, y: 0 }, imageId: 'door-wooden' }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ walls: [wall], doors: [door] }), viewport)

    // Two sub-paths → two wall strokes (the wall is broken by the opening).
    expect(calls.filter((c) => c.op === 'stroke' && c.fillStyle === WALL_COLOR)).toHaveLength(2)

    const gridStrokeIndex = calls.findIndex(
      (c) => c.op === 'stroke' && c.fillStyle === GRID_LINE_COLOR,
    )
    const wallCalls = calls.slice(gridStrokeIndex + 1)
    const starts = wallCalls.filter((c) => c.op === 'moveTo').map((c) => c.args[0] as number)
    // Opening 1.5..2.5 plus 1/6 clearance → ends at 1.3333 and 2.6667 cells (*32px).
    expect(starts[0]).toBeCloseTo(0)
    expect(starts[1]).toBeCloseTo((2.5 + 1 / 6) * 32)
    const ends = wallCalls.filter((c) => c.op === 'lineTo').map((c) => c.args[0] as number)
    expect(ends[0]).toBeCloseTo((1.5 - 1 / 6) * 32)
    expect(ends[1]).toBeCloseTo(4 * 32)
  })

  it('draws a closed contour as one closed path', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
        { x: 0, y: 2 },
        { x: 0, y: 0 },
      ],
      { id: 'w1' },
    )
    const { ctx, raw, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ walls: [wall] }), viewport)

    // Only the wall closes its path (no regions in the model).
    expect(calls.filter((c) => c.op === 'closePath')).toHaveLength(1)
    expect(calls.filter((c) => c.op === 'stroke' && c.fillStyle === WALL_COLOR)).toHaveLength(1)
    expect(raw.lineJoin).toBe('round')
  })

  it('leaves an open wall polyline unclosed', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 2 },
      ],
      { id: 'w1' },
    )
    const { ctx, raw, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ walls: [wall] }), viewport)

    expect(calls.some((c) => c.op === 'closePath')).toBe(false)
    expect(raw.lineCap).toBe('round')
  })

  it('draws a door as a filled rectangle along its opening', () => {
    const door = { id: 'd1', a: { x: 1, y: 0 }, b: { x: 2, y: 0 }, imageId: 'door-wooden' }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport)

    const doorRects = calls.filter((c) => c.op === 'fillRect' && c.fillStyle === DOOR_FILL_COLOR)
    expect(doorRects).toHaveLength(1)
  })

  it('falls back to a filled door when its variant texture is missing', () => {
    const door = {
      id: 'd1',
      a: { x: 1, y: 0 },
      b: { x: 2, y: 0 },
      imageId: 'door-iron',
    }
    const textures = { tileTextures: {}, objectTextures: {} }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport, textures)

    expect(calls.some((c) => c.op === 'fillRect' && c.fillStyle === DOOR_FILL_COLOR)).toBe(true)
    expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
  })

  it('falls back to a filled door when the whole atlas is absent', () => {
    const door = {
      id: 'd1',
      a: { x: 1, y: 0 },
      b: { x: 2, y: 0 },
      imageId: 'door-iron',
    }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport)

    expect(calls.some((c) => c.op === 'fillRect' && c.fillStyle === DOOR_FILL_COLOR)).toBe(true)
    expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
  })

  it('draws a door with its variant texture from objectTextures', () => {
    const door = {
      id: 'd1',
      a: { x: 1, y: 0 },
      b: { x: 2, y: 0 },
      imageId: 'door-iron',
    }
    const image = {} as HTMLImageElement
    const textures = { tileTextures: {}, objectTextures: { 'door-iron': image } }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport, textures)

    expect(calls.some((c) => c.op === 'drawImage' && c.args[0] === image)).toBe(true)
    expect(calls.some((c) => c.op === 'fillRect' && c.fillStyle === DOOR_FILL_COLOR)).toBe(false)
  })

  it('resolves the door texture by its own variant imageId', () => {
    const door = { id: 'd1', a: { x: 1, y: 0 }, b: { x: 2, y: 0 }, imageId: 'door-stone' }
    const stone = {} as HTMLImageElement
    const wooden = {} as HTMLImageElement
    const textures = {
      tileTextures: {},
      objectTextures: { 'door-wooden': wooden, 'door-stone': stone },
    }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport, textures)

    const drawn = calls.filter((c) => c.op === 'drawImage').map((c) => c.args[0])
    expect(drawn).toContain(stone)
    expect(drawn).not.toContain(wooden)
  })

  it('rotates the door strip along the a–b segment', () => {
    const door = { id: 'd1', a: { x: 1, y: 1 }, b: { x: 1, y: 2 }, imageId: 'door-wooden' }
    const { ctx, raw, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport)

    expect(
      calls.filter((c) => c.op === 'fillRect' && c.fillStyle === DOOR_FILL_COLOR),
    ).toHaveLength(1)
    expect(raw.lastRotate).toBeCloseTo(Math.PI / 2)
  })

  it('anchors the door translation at the segment start', () => {
    const door = { id: 'd1', a: { x: 2, y: 3 }, b: { x: 3, y: 3 }, imageId: 'door-wooden' }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ doors: [door] }), viewport)

    const translate = calls.find((c) => c.op === 'translate')
    expect(translate?.args).toEqual([2 * 32, 3 * 32])
  })

  it('falls back to a colour ellipse when no texture is loaded', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({ objects: [{ id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' }] }),
      viewport,
    )

    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === OBJECT_COLORS.torch)).toBe(true)
  })

  it('anchors object rendering at the float top-left plus half the footprint', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        objects: [
          { id: 1, kindId: 'torch', x: 1.5, y: 2, scale: { w: 2, h: 1 }, imageId: 'torch-wall' },
        ],
      }),
      viewport,
    )

    // cx = 1.5*32 + (2*32)/2 = 80; cy = 2*32 + (1*32)/2 = 80.
    const translate = calls.find((c) => c.op === 'translate')
    expect(translate?.args).toEqual([1.5 * 32 + 32, 2 * 32 + 16])
  })

  it('draws objects below the walls (layer order)', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ],
      { id: 'w1' },
    )
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        objects: [{ id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' }],
        walls: [wall],
      }),
      viewport,
    )

    const objectFill = calls.findIndex(
      (c) => c.op === 'fill' && c.fillStyle === OBJECT_COLORS.torch,
    )
    const wallStroke = calls.findIndex((c) => c.op === 'stroke' && c.fillStyle === WALL_COLOR)
    expect(objectFill).toBeGreaterThanOrEqual(0)
    expect(wallStroke).toBeGreaterThan(objectFill)
  })

  it('draws light glow and marker by default', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({ lights: [{ id: 1, x: 1, y: 1, radius: 2, color: '#ffdd88' }] }),
      viewport,
    )

    expect(calls.some((c) => c.op === 'arc')).toBe(true)
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === LIGHT_MARKER_COLOR)).toBe(true)
  })

  it('skips lights when includeLight is false', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({ lights: [{ id: 1, x: 1, y: 1, radius: 2, color: '#ffdd88' }] }),
      viewport,
      undefined,
      { includeLight: false },
    )
    // Grid points still draw arcs; the light glow/marker must not.
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === LIGHT_MARKER_COLOR)).toBe(false)
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === LIGHT_GLOW_COLOR)).toBe(false)
  })

  it('draws an object with its variant texture stretched to the footprint', () => {
    const image = {} as HTMLImageElement
    const textures = { tileTextures: {}, objectTextures: { 'table-wooden': image } }
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        objects: [
          { id: 1, kindId: 'table', x: 1, y: 1, scale: { w: 2, h: 1 }, imageId: 'table-wooden' },
        ],
      }),
      viewport,
      textures,
    )

    // w=64, h=32 → drawImage(-32, -16, 64, 32) around the translated centre.
    const drawn = calls.find((c) => c.op === 'drawImage' && c.args[0] === image)
    expect(drawn?.args).toEqual([image, -32, -16, 64, 32])
    // No colour swatch when a texture is present.
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === OBJECT_COLORS.table)).toBe(false)
  })

  it('rotates an object texture around its centre', () => {
    const image = {} as HTMLImageElement
    const textures = { tileTextures: {}, objectTextures: { 'table-wooden': image } }
    const { ctx, calls, raw } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        objects: [{ id: 1, kindId: 'table', x: 1, y: 1, rotation: 90, imageId: 'table-wooden' }],
      }),
      viewport,
      textures,
    )

    expect(raw.lastRotate).toBeCloseTo(Math.PI / 2)
    expect(calls.some((c) => c.op === 'drawImage' && c.args[0] === image)).toBe(true)
  })

  it('resolves the texture by the instance variant imageId', () => {
    const wooden = {} as HTMLImageElement
    const round = {} as HTMLImageElement
    const textures = {
      tileTextures: {},
      objectTextures: { 'table-wooden': wooden, 'table-round': round },
    }
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({ objects: [{ id: 1, kindId: 'table', x: 1, y: 1, imageId: 'table-round' }] }),
      viewport,
      textures,
    )

    const drawn = calls.filter((c) => c.op === 'drawImage').map((c) => c.args[0])
    expect(drawn).toContain(round)
    expect(drawn).not.toContain(wooden)
  })

  it('falls back to a colour swatch when the variant texture is missing', () => {
    const textures = { tileTextures: {}, objectTextures: {} }
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({ objects: [{ id: 1, kindId: 'table', x: 1, y: 1, imageId: 'table-round' }] }),
      viewport,
      textures,
    )

    expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === OBJECT_COLORS.table)).toBe(true)
  })

  it('draws grid lines over landscape textures and stairs, under points and objects', () => {
    const regionImage = {} as HTMLImageElement
    const objectImage = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image: regionImage, size: 64 } },
      objectTextures: { 'table-wooden': objectImage },
    }
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const stairs = {
      id: 's1',
      polygon: square(1, 1, 2, 2),
    }
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        regions: [region],
        stairs: [stairs],
        objects: [{ id: 1, kindId: 'table', x: 1, y: 1, imageId: 'table-wooden' }],
      }),
      viewport,
      textures,
    )

    const regionIndex = calls.findIndex((c) => c.op === 'drawImage' && c.args[0] === regionImage)
    const stairsIndex = calls.findIndex((c) => c.op === 'fill' && c.fillStyle === STAIRS_FILL_COLOR)
    const underlayIndex = calls.findIndex(
      (c) => c.op === 'stroke' && c.fillStyle === GRID_LINE_UNDERLAY_COLOR,
    )
    const darkIndex = calls.findIndex((c) => c.op === 'stroke' && c.fillStyle === GRID_LINE_COLOR)
    const gridIndex = calls.findIndex((c) => c.op === 'arc')
    const objectIndex = calls.findIndex((c) => c.op === 'drawImage' && c.args[0] === objectImage)

    expect(regionIndex).toBeGreaterThanOrEqual(0)
    expect(stairsIndex).toBeGreaterThan(regionIndex)
    // Линии сетки — поверх текстур ландшафта и лестниц, под точками/объектами.
    expect(underlayIndex).toBeGreaterThan(stairsIndex)
    expect(darkIndex).toBeGreaterThan(underlayIndex)
    expect(gridIndex).toBeGreaterThan(darkIndex)
    expect(objectIndex).toBeGreaterThan(gridIndex)
  })

  it('tiles a region with its texture, scaled by the viewport cell size', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 64 } },
      objectTextures: {},
    }
    // size 64 = 1 клетка (ref 64); cellSize 32 → плитка 32px; 4×4 клетки → 4×4 плиток.
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ regions: [region] }), viewport, textures)

    expect(calls.some((c) => c.op === 'clip')).toBe(true)
    const drawn = calls.filter((c) => c.op === 'drawImage')
    expect(drawn).toHaveLength(16)
    expect(drawn[0].args).toEqual([image, 0, 0, 32, 32])
    expect(drawn[15].args).toEqual([image, 96, 96, 32, 32])
  })

  it('scales the texture tile with the zoom (cell size)', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 128 } },
      objectTextures: {},
    }
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const { ctx, calls } = makeFakeCtx(512, 512)
    renderMap(ctx, baseModel({ regions: [region] }), { ...viewport, cellSize: 64 }, textures)

    // size 128 = 2 клетки; cellSize 64 → плитка 128px; 4×4 клетки → 2×2 плиток.
    const drawn = calls.filter((c) => c.op === 'drawImage')
    expect(drawn).toHaveLength(4)
    expect(drawn[0].args).toEqual([image, 0, 0, 128, 128])
  })

  it('anchors the texture phase to the world, independent of scroll', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 64 } },
      objectTextures: {},
    }
    // Регион не выровнен по мировому нулю; вьюпорт прокручен.
    const region = createTerrainRegion('floor', square(0.5, 0.5, 2.5, 1.5), 0, 'r')
    const scrolled: Viewport = { ...viewport, offsetX: 10, offsetY: 20 }
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ regions: [region] }), scrolled, textures)

    const drawn = calls.filter((c) => c.op === 'drawImage')
    // worldSize 1 клетка; cols 0..2, rows 0..1 → 6 плиток, фаза от мирового нуля.
    expect(drawn).toHaveLength(6)
    expect(drawn[0].args).toEqual([image, -10, -20, 32, 32])
    expect(drawn[5].args).toEqual([image, 54, 12, 32, 32])
  })

  it('falls back to colour when the texture tile count exceeds the cap', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 64 } },
      objectTextures: {},
    }
    const side = Math.ceil(Math.sqrt(MAX_TEXTURE_TILES_PER_REGION)) + 1
    const region = createTerrainRegion('floor', square(0, 0, side, side), 0, 'r')
    const { ctx, calls } = makeFakeCtx(64, 64)
    renderMap(ctx, baseModel({ regions: [region] }), viewport, textures)

    expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === TILE_COLORS.floor)).toBe(true)
  })

  it('still tiles a region whose tile count is just under the cap', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 64 } },
      objectTextures: {},
    }
    const side = Math.floor(Math.sqrt(MAX_TEXTURE_TILES_PER_REGION)) - 2
    const region = createTerrainRegion('floor', square(0, 0, side, side), 0, 'r')
    const { ctx, calls } = makeFakeCtx(64, 64)
    renderMap(ctx, baseModel({ regions: [region] }), viewport, textures)

    expect(calls.filter((c) => c.op === 'drawImage')).toHaveLength(side * side)
  })

  it('tiles a region deterministically across renders', () => {
    const image = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image, size: 64 } },
      objectTextures: {},
    }
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const first = makeFakeCtx()
    const second = makeFakeCtx()
    renderMap(first.ctx, baseModel({ regions: [region] }), viewport, textures)
    renderMap(second.ctx, baseModel({ regions: [region] }), viewport, textures)

    const drawnArgs = (calls: { op: string; args: unknown[] }[]) =>
      calls.filter((c) => c.op === 'drawImage').map((c) => c.args)
    expect(drawnArgs(second.calls)).toEqual(drawnArgs(first.calls))
  })

  it('renders a region with colour only when no texture is loaded', () => {
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ regions: [region] }), viewport)

    expect(calls.some((c) => c.op === 'fill' && c.fillStyle === TILE_COLORS.floor)).toBe(true)
    expect(calls.some((c) => c.op === 'drawImage')).toBe(false)
  })

  it('tiles a region with deterministic variants from the texture pool', () => {
    const base = {} as HTMLImageElement
    const variantA = {} as HTMLImageElement
    const variantB = {} as HTMLImageElement
    const textures = {
      tileTextures: { floor: { image: base, size: 64, pool: [variantA, variantB] } },
      objectTextures: {},
    }
    const region = createTerrainRegion('floor', square(0, 0, 4, 4), 0, 'r')
    const first = makeFakeCtx()
    const second = makeFakeCtx()
    renderMap(first.ctx, baseModel({ regions: [region] }), viewport, textures)
    renderMap(second.ctx, baseModel({ regions: [region] }), viewport, textures)

    const imagesOf = (calls: { op: string; args: unknown[] }[]) =>
      calls.filter((c) => c.op === 'drawImage').map((c) => c.args[0])
    const firstImages = imagesOf(first.calls)
    expect(firstImages).toHaveLength(16)
    expect(firstImages).not.toContain(base)
    expect(new Set(firstImages).size).toBeGreaterThan(1)
    // Вариант — функция координаты плитки (col, row), а не порядка обхода:
    // сверяем всю row-major последовательность (ловит и транспонирование, и
    // смену обхода цикла).
    const pool = [variantA, variantB]
    const expected: HTMLImageElement[] = []
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        expected.push(pool[pickIndexFromCoords(col, row, pool.length)])
      }
    }
    expect(firstImages).toEqual(expected)
    expect(imagesOf(second.calls)).toEqual(firstImages)
  })
})

describe('renderMap text', () => {
  const baseStyle: TextStyle = {
    fontSize: 24,
    fontFamily: 'sans',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
  }
  const makeText = (
    overrides: Partial<MapModel['texts'][number]> = {},
  ): MapModel['texts'][number] => ({
    id: 't1',
    x: 1,
    y: 1,
    content: 'Hi',
    style: baseStyle,
    ...overrides,
  })

  it('draws text last with a white outline pass, then a black fill (no plate)', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        lights: [{ id: 1, x: 1, y: 1, radius: 3, color: '#ffdd88' }],
        texts: [makeText()],
      }),
      viewport,
    )

    const lightGlowIndex = calls.findIndex(
      (c) => c.op === 'fill' && c.fillStyle === LIGHT_GLOW_COLOR,
    )
    const strokeIndex = calls.findIndex((c) => c.op === 'strokeText')
    const fillIndex = calls.findIndex((c) => c.op === 'fillText')
    expect(strokeIndex).toBeGreaterThan(lightGlowIndex)
    expect(fillIndex).toBeGreaterThan(strokeIndex)

    const stroke = calls[strokeIndex]
    expect(stroke.fillStyle).toBe(TEXT_OUTLINE_COLOR)
    expect(stroke.font).toContain('12px') // 24px at base 64 → 12px at cellSize 32
    expect(stroke.font).toContain('sans-serif')
    expect(stroke.textAlign).toBe('left')
    expect(stroke.textBaseline).toBe('middle')
    expect(stroke.args).toEqual(['Hi', 32, 32]) // x*cellSize, y*cellSize

    const fill = calls[fillIndex]
    expect(fill.fillStyle).toBe(TEXT_FILL_COLOR)
    expect(fill.args).toEqual(['Hi', 32, 32])
    // No background plate/rect for the text: only the canvas background fillRect.
    expect(calls.filter((c) => c.op === 'fillRect')).toHaveLength(1)
  })

  it('builds bold/italic font, family stack, alignment and scaled size', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        texts: [
          makeText({
            x: 2,
            y: 3,
            content: 'Z',
            style: {
              ...baseStyle,
              fontSize: 64,
              fontFamily: 'mono',
              bold: true,
              italic: true,
              align: 'center',
            },
          }),
        ],
      }),
      viewport,
    )
    const fill = calls.find((c) => c.op === 'fillText')!
    expect(fill.font).toContain('italic 700 32px')
    expect(fill.font).toContain('monospace')
    expect(fill.textAlign).toBe('center')
    expect(fill.args).toEqual(['Z', 64, 96])

    const { ctx: rightCtx, calls: rightCalls } = makeFakeCtx()
    renderMap(
      rightCtx,
      baseModel({
        texts: [
          makeText({
            style: { ...baseStyle, fontFamily: 'serif', align: 'right' },
          }),
        ],
      }),
      viewport,
    )
    const rightFill = rightCalls.find((c) => c.op === 'fillText')!
    expect(rightFill.font).toContain('serif')
    expect(rightFill.textAlign).toBe('right')
  })

  it('renders multiline text with 1.25 line height, centered on the anchor', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        texts: [
          makeText({
            x: 1,
            y: 2,
            content: 'A\r\nB',
            style: { ...baseStyle, fontSize: 64 },
          }),
        ],
      }),
      viewport,
    )
    // fontSize 64 → 32px; lineHeight = 40; anchor y = 64 → lines at 44 and 84.
    const fills = calls.filter((c) => c.op === 'fillText')
    expect(fills.map((c) => c.args)).toEqual([
      ['A', 32, 44],
      ['B', 32, 84],
    ])
    expect(calls.filter((c) => c.op === 'strokeText')).toHaveLength(2)
  })

  it('skips empty lines while preserving their line slot', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        texts: [
          makeText({
            y: 2,
            content: 'A\n\nB',
            style: { ...baseStyle, fontSize: 64 },
          }),
        ],
      }),
      viewport,
    )
    const fills = calls.filter((c) => c.op === 'fillText')
    expect(fills.map((c) => c.args)).toEqual([
      ['A', 32, 24],
      ['B', 32, 104],
    ])
  })

  it('draws underlines for each non-empty line in both outline and fill passes', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(
      ctx,
      baseModel({
        texts: [
          makeText({
            x: 1,
            y: 1,
            content: 'AB',
            style: { ...baseStyle, fontSize: 64, underline: true, align: 'right' },
          }),
        ],
      }),
      viewport,
    )
    // Screen font 32px; measured width = 2 * 32 * 0.6 = 38.4; right-aligned at x=32.
    const lines = calls.filter((c) => c.op === 'stroke')
    const outlineLine = lines.find((c) => c.fillStyle === TEXT_OUTLINE_COLOR)
    const fillLine = lines.find((c) => c.fillStyle === TEXT_FILL_COLOR)
    expect(outlineLine).toBeDefined()
    expect(fillLine).toBeDefined()
    const underlineY = 32 + 32 * 0.42
    const textIndex = calls.findIndex((c) => c.op === 'strokeText')
    const move = calls.slice(textIndex).find((c) => c.op === 'moveTo')!
    const line = calls.slice(textIndex).find((c) => c.op === 'lineTo')!
    expect(move.args[0]).toBeCloseTo(32 - 38.4)
    expect(move.args[1]).toBeCloseTo(underlineY)
    expect(line.args[0]).toBeCloseTo(32)
    expect(line.args[1]).toBeCloseTo(underlineY)
    // Underline has a white underlay pass and a black fill pass.
    expect(
      calls.filter((c) => c.op === 'stroke' && c.fillStyle === TEXT_OUTLINE_COLOR),
    ).toHaveLength(1)
    expect(calls.filter((c) => c.op === 'stroke' && c.fillStyle === TEXT_FILL_COLOR)).toHaveLength(
      1,
    )
  })

  it('saves and restores canvas state around the text pass', () => {
    const { ctx, calls } = makeFakeCtx()
    renderMap(ctx, baseModel({ texts: [makeText()] }), viewport)
    const textIndex = calls.findIndex((c) => c.op === 'fillText')
    const saveIndex = calls
      .slice(0, textIndex)
      .map((c) => c.op)
      .lastIndexOf('save')
    const restoreOffset = calls.slice(textIndex).findIndex((c) => c.op === 'restore')
    expect(saveIndex).toBeGreaterThanOrEqual(0)
    expect(restoreOffset).toBeGreaterThanOrEqual(0)
    const restoreIndex = textIndex + restoreOffset
    expect(saveIndex).toBeLessThan(textIndex)
    expect(textIndex).toBeLessThan(restoreIndex)
  })
})

describe('wallPath', () => {
  it('drops the duplicated closing point and flags a closed contour', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
        { x: 0, y: 0 },
      ],
      { id: 'w1' },
    )
    expect(wallPath(wall)).toEqual({
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
      ],
      closed: true,
    })
  })

  it('keeps an open polyline as-is', () => {
    const wall = createWallSegment(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ],
      { id: 'w1' },
    )
    expect(wallPath(wall)).toEqual({
      points: [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ],
      closed: false,
    })
  })

  it('does not treat a degenerate 2-point loop as closed', () => {
    const wall = createWallSegment(
      [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ],
      { id: 'w1' },
    )
    expect(wallPath(wall).closed).toBe(false)
  })
})

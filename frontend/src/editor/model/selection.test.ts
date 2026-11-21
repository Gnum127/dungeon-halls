import { describe, expect, it } from 'vitest'
import {
  footprintRect,
  doorHandleAt,
  MIN_OBJECT_SCALE,
  resizeHandleAt,
  resizeHandlePoints,
  resizedFootprint,
  rotationHandleAt,
  rotationHandlePoint,
  stairsHandleAt,
} from './selection'
import { createStairsPolygon } from './stairs'
import type { MapObject } from './types'

const object: MapObject = {
  id: 1,
  kindId: 'table',
  x: 1,
  y: 2,
  scale: { w: 2, h: 3 },
  imageId: 'table-wooden',
}

describe('footprintRect / resizeHandlePoints', () => {
  it('derives the footprint and its four corners', () => {
    expect(footprintRect(object)).toEqual({ x: 1, y: 2, w: 2, h: 3 })
    expect(resizeHandlePoints(object)).toEqual({
      nw: { x: 1, y: 2 },
      ne: { x: 3, y: 2 },
      se: { x: 3, y: 5 },
      sw: { x: 1, y: 5 },
    })
  })

  it('defaults a missing scale to 1×1', () => {
    expect(footprintRect({ id: 1, kindId: 'chair', x: 4, y: 5, imageId: 'chair-wooden' })).toEqual({
      x: 4,
      y: 5,
      w: 1,
      h: 1,
    })
  })
})

describe('resizeHandleAt', () => {
  it('hits a corner within the pixel-based reach', () => {
    expect(resizeHandleAt(object, { x: 3, y: 5 }, 32)).toBe('se')
    expect(resizeHandleAt(object, { x: 1.1, y: 1.9 }, 32)).toBe('nw')
  })

  it('returns null away from every corner', () => {
    expect(resizeHandleAt(object, { x: 2, y: 3.5 }, 32)).toBeNull()
  })

  it('keeps a minimum 7px reach at tiny cell sizes', () => {
    // cellSize 8: пиксельный reach 7px = 0.875 клетки, но клампится долей
    // меньшей стороны (0.4·2 = 0.8) — угол (3,5) ловит точку на 0.8 в стороне.
    expect(resizeHandleAt(object, { x: 3.8, y: 5.8 }, 8)).toBe('se')
  })

  it('does not turn a tiny 1×1 drag into a resize', () => {
    // 1×1 при мелком зуме: центр клетки (0.5,0.5) — «перемещение», не хендл.
    const tiny: MapObject = { id: 9, kindId: 'chair', x: 0, y: 0, imageId: 'chair-wooden' }
    expect(resizeHandleAt(tiny, { x: 0.5, y: 0.5 }, 8)).toBeNull()
    // У самого угла хендл всё ещё ловится.
    expect(resizeHandleAt(tiny, { x: 0.1, y: 0.1 }, 8)).toBe('nw')
  })
})

describe('resizedFootprint', () => {
  it('grows from the se corner keeping the opposite (nw) corner anchored (float)', () => {
    expect(resizedFootprint(object, 'se', { x: 4.2, y: 7.4 })).toEqual({
      x: 1,
      y: 2,
      scale: { w: 3.2, h: 5.4 },
    })
  })

  it('grows from the nw corner keeping the se corner anchored', () => {
    expect(resizedFootprint(object, 'nw', { x: 0, y: 1 })).toEqual({
      x: 0,
      y: 1,
      scale: { w: 3, h: 4 },
    })
  })

  it('handles the ne and sw corners symmetrically', () => {
    expect(resizedFootprint(object, 'ne', { x: 5, y: 1 })).toEqual({
      x: 1,
      y: 1,
      scale: { w: 4, h: 4 },
    })
    expect(resizedFootprint(object, 'sw', { x: 0, y: 6 })).toEqual({
      x: 0,
      y: 2,
      scale: { w: 3, h: 4 },
    })
  })

  it('keeps the minimum size when dragged onto the anchor', () => {
    expect(resizedFootprint(object, 'se', { x: 1, y: 2 })).toEqual({
      x: 1,
      y: 2,
      scale: { w: MIN_OBJECT_SCALE, h: MIN_OBJECT_SCALE },
    })
  })

  it('never lets the origin go negative', () => {
    expect(resizedFootprint(object, 'se', { x: -5, y: -5 })).toEqual({
      x: 0,
      y: 0,
      scale: { w: 1, h: 2 },
    })
  })

  it('keeps a fractional size for a fractional origin and drag (no cell rounding)', () => {
    const float = { id: 2, kindId: 'chair' as const, x: 2.5, y: 3.5, imageId: 'chair-wooden' }
    expect(resizedFootprint(float, 'se', { x: 5, y: 6 })).toEqual({
      x: 2.5,
      y: 3.5,
      scale: { w: 2.5, h: 2.5 },
    })
    const tiny = resizedFootprint(float, 'se', { x: 2.6, y: 3.6 })
    expect(tiny.scale.w).toBeCloseTo(MIN_OBJECT_SCALE)
    expect(tiny.scale.h).toBeCloseTo(MIN_OBJECT_SCALE)
  })

  it('allows the right/bottom edge to overhang the map (only the origin is clamped)', () => {
    expect(resizedFootprint(object, 'se', { x: 50, y: 60 })).toEqual({
      x: 1,
      y: 2,
      scale: { w: 49, h: 58 },
    })
  })

  it('keeps the minimum when the anchor sits at the map origin', () => {
    const atZero = { id: 3, kindId: 'chair' as const, x: 0, y: 0, imageId: 'chair-wooden' }
    // Тянем se за пределы origin: кламп в 0 оставляет минимальный размер.
    expect(resizedFootprint(atZero, 'se', { x: -3, y: -3 })).toEqual({
      x: 0,
      y: 0,
      scale: { w: MIN_OBJECT_SCALE, h: MIN_OBJECT_SCALE },
    })
  })
})

describe('rotationHandle', () => {
  it('sits above the top centre and is detected within reach', () => {
    const point = rotationHandlePoint(object, 32)
    expect(point.x).toBeCloseTo(2)
    expect(point.y).toBeCloseTo(2 - 20 / 32)
    expect(rotationHandleAt(object, point, 32)).toBe(true)
    expect(rotationHandleAt(object, { x: 1.1, y: 3.5 }, 32)).toBe(false)
    expect(rotationHandleAt(object, point, 0)).toBe(false)
  })
})

describe('doorHandleAt', () => {
  const door = { id: 'd1', a: { x: 1, y: 1 }, b: { x: 3, y: 1 }, imageId: 'door-wooden' }

  it('detects the a/b endpoints, the body and a miss', () => {
    expect(doorHandleAt(door, { x: 1, y: 1 }, 32)).toBe('a')
    expect(doorHandleAt(door, { x: 3, y: 1 }, 32)).toBe('b')
    expect(doorHandleAt(door, { x: 2, y: 1.1 }, 32)).toBe('body')
    expect(doorHandleAt(door, { x: 2, y: 3 }, 32)).toBeNull()
  })
})

describe('stairsHandleAt', () => {
  const stairs = createStairsPolygon(
    [
      { x: 1, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 1, y: 2 },
    ],
    's1',
  )

  it('detects the three control points and a miss', () => {
    expect(stairsHandleAt(stairs, { x: 1, y: 1 }, 32)).toBe('start')
    expect(stairsHandleAt(stairs, { x: 3, y: 1 }, 32)).toBe('base')
    expect(stairsHandleAt(stairs, { x: 3, y: 2 }, 32)).toBe('end')
    expect(stairsHandleAt(stairs, { x: 10, y: 10 }, 32)).toBeNull()
  })

  it('picks the nearer control point when two are in reach', () => {
    // Полигон с близкими start/base (0.2 клетки): при reach 0.25 обе точки
    // попадают в зону — побеждать должна ближайшая.
    const close = {
      id: 's2',
      polygon: [
        { x: 1, y: 1 },
        { x: 1.2, y: 1 },
        { x: 1.2, y: 2 },
        { x: 1, y: 2 },
      ],
    }
    expect(stairsHandleAt(close, { x: 1.05, y: 1 }, 32)).toBe('start')
    expect(stairsHandleAt(close, { x: 1.15, y: 1 }, 32)).toBe('base')
  })
})

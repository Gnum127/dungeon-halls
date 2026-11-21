import { describe, expect, it } from 'vitest'
import { createStairsPolygon, stairsControlPoints } from './stairs'

const square = [
  { x: 1, y: 1 },
  { x: 3, y: 1 },
  { x: 3, y: 2 },
  { x: 1, y: 2 },
]

describe('stairsControlPoints', () => {
  it('returns the first three vertices as start/base/end', () => {
    expect(stairsControlPoints(createStairsPolygon(square, 's1'))).toEqual({
      start: { x: 1, y: 1 },
      base: { x: 3, y: 1 },
      end: { x: 3, y: 2 },
    })
  })

  it('copies the points (no aliasing into the model)', () => {
    const stairs = createStairsPolygon(square, 's1')
    const control = stairsControlPoints(stairs)
    if (!control) throw new Error('expected control points')
    expect(control.start).not.toBe(stairs.polygon[0])
    expect(control.start).toEqual(stairs.polygon[0])
  })

  it('returns null when there are fewer than three vertices', () => {
    expect(
      stairsControlPoints({
        id: 'x',
        polygon: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
        ],
      }),
    ).toBeNull()
  })
})

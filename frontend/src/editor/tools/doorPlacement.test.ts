import { describe, expect, it } from 'vitest'
import { applyCommand } from '../model/commands'
import { createEmptyMap } from '../model/createEmptyMap'
import { createTerrainRegion } from '../model/regions'
import { createWallSegment } from '../model/wallSegments'
import { doorEndpoints } from './doorPlacement'
import type { MapModel } from '../model/types'
import type { Point } from '@/shared/point'

const square = (x: number, y: number, size: number): Point[] => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
]

function withWall(): MapModel {
  return applyCommand(createEmptyMap(12, 4), {
    kind: 'setWalls',
    updates: [
      {
        segment: createWallSegment(
          [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
          ],
          { id: 'w1' },
        ),
        present: true,
      },
    ],
  })
}

describe('doorEndpoints', () => {
  it('snaps both ends to the half-cell grid (0.5)', () => {
    expect(doorEndpoints({ x: 1.2, y: 1.2 }, { x: 3.7, y: 1.2 })).toEqual({
      a: { x: 1, y: 1 },
      b: { x: 3.5, y: 1 },
    })
  })

  it('reaches mid-edge (0.5, 0) and cell centre (0.5, 0.5)', () => {
    expect(doorEndpoints({ x: 0.4, y: 0.1 }, { x: 2.6, y: 0.6 })).toEqual({
      a: { x: 0.5, y: 0 },
      b: { x: 2.5, y: 0.5 },
    })
  })

  it('does not depend on coverage (always the full 0.5 grid)', () => {
    const plain = createEmptyMap(12, 12)
    const covered = applyCommand(plain, {
      kind: 'addRegion',
      region: createTerrainRegion('floor', square(0, 0, 6), 0, 'r'),
    })
    const start = { x: 1.4, y: 1.4 }
    const end = { x: 3.4, y: 3.4 }
    expect(doorEndpoints(start, end)).toEqual(doorEndpoints(start, end))
    expect(covered.regions).toHaveLength(1)
    expect(doorEndpoints(start, end)).toEqual({ a: { x: 1.5, y: 1.5 }, b: { x: 3.5, y: 3.5 } })
  })

  it('collapses to a zero-length opening when both clicks coincide', () => {
    expect(doorEndpoints({ x: 1.3, y: 1.3 }, { x: 1.3, y: 1.3 })).toEqual({
      a: { x: 1.5, y: 1.5 },
      b: { x: 1.5, y: 1.5 },
    })
  })

  it('does NOT snap the door onto a wall — it stays on the half grid', () => {
    // Off-lattice start near the wall axis: wall-align would project the anchor
    // onto the axis (4.5,0)→(6.5,0), while the door keeps half-grid ends.
    expect(withWall().walls).toHaveLength(1)
    expect(doorEndpoints({ x: 4.4, y: 0.3 }, { x: 6.6, y: 0.3 })).toEqual({
      a: { x: 4.5, y: 0.5 },
      b: { x: 6.5, y: 0.5 },
    })
  })

  it('keeps an arbitrary (non-wall) direction between the two clicks', () => {
    expect(doorEndpoints({ x: 4.2, y: 1.2 }, { x: 6.2, y: 3.2 })).toEqual({
      a: { x: 4, y: 1 },
      b: { x: 6, y: 3 },
    })
  })
})

import { describe, expect, it } from 'vitest'
import { doorEndpoints } from './doorPlacement'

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

  it('collapses to a zero-length opening when both clicks coincide', () => {
    expect(doorEndpoints({ x: 1.3, y: 1.3 }, { x: 1.3, y: 1.3 })).toEqual({
      a: { x: 1.5, y: 1.5 },
      b: { x: 1.5, y: 1.5 },
    })
  })

  it('does not project onto a wall axis (stays on the half grid)', () => {
    // Wall-aligned code would project the anchor onto the axis (4.5,0)→(6.5,0);
    // the door keeps half-grid ends instead (no coverage/wall input at all).
    expect(doorEndpoints({ x: 4.4, y: 0.3 }, { x: 6.6, y: 0.3 })).toEqual({
      a: { x: 4.5, y: 0.5 },
      b: { x: 6.5, y: 0.5 },
    })
  })

  it('keeps an arbitrary (non-axis) direction between the two clicks', () => {
    expect(doorEndpoints({ x: 4.2, y: 1.2 }, { x: 6.2, y: 3.2 })).toEqual({
      a: { x: 4, y: 1 },
      b: { x: 6, y: 3 },
    })
  })
})

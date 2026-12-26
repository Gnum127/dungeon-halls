import { describe, expect, it } from 'vitest'
import { topmostTextAt } from './textHitTest'
import type { MapText } from '../model/text'

const style: MapText['style'] = {
  fontSize: 24,
  fontFamily: 'sans',
  bold: false,
  italic: false,
  underline: false,
  align: 'left',
}

function text(id: string, x: number, y: number, content = 'Hi'): MapText {
  return { id, x, y, content, style }
}

describe('topmostTextAt', () => {
  it('returns the topmost (last drawn) text containing the point', () => {
    const lower = text('a', 1, 1)
    const upper = text('b', 1, 1)
    expect(topmostTextAt([lower, upper], { x: 1.1, y: 1 })).toBe(upper)
  })

  it('returns null outside every text and for an empty list', () => {
    expect(topmostTextAt([text('a', 1, 1)], { x: 5, y: 5 })).toBeNull()
    expect(topmostTextAt([], { x: 1, y: 1 })).toBeNull()
  })

  it('respects alignment when testing the anchor neighborhood', () => {
    const right: MapText = { ...text('r', 4, 2), style: { ...style, align: 'right' } }
    // Якорь справа: точка левее якоря внутри блока — попадание, правее — нет.
    expect(topmostTextAt([right], { x: 3.9, y: 2 })).toBe(right)
    expect(topmostTextAt([right], { x: 4.2, y: 2 })).toBeNull()
  })
})

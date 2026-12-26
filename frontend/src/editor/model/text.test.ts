import { describe, expect, it } from 'vitest'
import { DEFAULT_CELL_SIZE } from '@/config/map.config'
import {
  DEFAULT_TEXT_FONT_SIZE,
  DEFAULT_TEXT_STYLE,
  MAX_TEXT_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_TEXT_FONT_SIZE,
  TEXT_CHAR_WIDTH_RATIO,
  TEXT_LINE_HEIGHT,
  applyTextStylePatch,
  assertValidMapText,
  assertValidTextStyle,
  cloneMapText,
  createMapText,
  isTextAnchorInBounds,
  isValidTextAlign,
  isValidTextContent,
  isValidTextFontFamily,
  isValidTextFontSize,
  isValidTextStyle,
  splitTextLines,
  textBounds,
  textContainsPoint,
  textWorldFontSize,
} from './text'
import type { MapText, TextStyle } from './text'

const GRID = { width: 10, height: 8 }
const style = (overrides: Partial<TextStyle> = {}): TextStyle => ({
  ...DEFAULT_TEXT_STYLE,
  ...overrides,
})
const text = (overrides: Partial<MapText> = {}): MapText => ({
  id: 't1',
  x: 5,
  y: 4,
  content: 'Hi',
  style: DEFAULT_TEXT_STYLE,
  ...overrides,
})

describe('text validators', () => {
  it('accepts font sizes within [MIN, MAX] integers including the bounds', () => {
    expect(isValidTextFontSize(MIN_TEXT_FONT_SIZE)).toBe(true)
    expect(isValidTextFontSize(MAX_TEXT_FONT_SIZE)).toBe(true)
    expect(isValidTextFontSize(DEFAULT_TEXT_FONT_SIZE)).toBe(true)
    expect(isValidTextFontSize(MIN_TEXT_FONT_SIZE - 1)).toBe(false)
    expect(isValidTextFontSize(MAX_TEXT_FONT_SIZE + 1)).toBe(false)
    expect(isValidTextFontSize(24.5)).toBe(false)
    expect(isValidTextFontSize(Number.NaN)).toBe(false)
    expect(isValidTextFontSize('24')).toBe(false)
  })

  it('validates align and font family against the known lists', () => {
    for (const align of ['left', 'center', 'right']) {
      expect(isValidTextAlign(align)).toBe(true)
    }
    expect(isValidTextAlign('justify')).toBe(false)
    expect(isValidTextAlign(1)).toBe(false)
    for (const family of ['sans', 'serif', 'mono']) {
      expect(isValidTextFontFamily(family)).toBe(true)
    }
    expect(isValidTextFontFamily('comic')).toBe(false)
    expect(isValidTextFontFamily(null)).toBe(false)
  })

  it('accepts non-empty content up to MAX_TEXT_LENGTH', () => {
    expect(isValidTextContent('Hello')).toBe(true)
    expect(isValidTextContent('x'.repeat(MAX_TEXT_LENGTH))).toBe(true)
    expect(isValidTextContent('x'.repeat(MAX_TEXT_LENGTH + 1))).toBe(false)
    expect(isValidTextContent('   ')).toBe(false)
    expect(isValidTextContent('')).toBe(false)
    expect(isValidTextContent(' \n\t ')).toBe(false)
    expect(isValidTextContent(42)).toBe(false)
  })

  it('validates complete text styles', () => {
    expect(isValidTextStyle(style())).toBe(true)
    expect(isValidTextStyle(null)).toBe(false)
    expect(isValidTextStyle([])).toBe(false)
    expect(isValidTextStyle({ ...style(), fontSize: 4 })).toBe(false)
    expect(isValidTextStyle({ ...style(), fontFamily: 'comic' })).toBe(false)
    expect(isValidTextStyle({ ...style(), align: 'justify' })).toBe(false)
    expect(isValidTextStyle({ ...style(), bold: 'yes' })).toBe(false)
    expect(isValidTextStyle({ ...style(), italic: 1 })).toBe(false)
    expect(isValidTextStyle({ ...style(), underline: undefined })).toBe(false)
  })

  it('assertValidTextStyle throws RangeError for invalid styles', () => {
    expect(() => assertValidTextStyle(style())).not.toThrow()
    expect(() => assertValidTextStyle(style({ fontSize: 1 }))).toThrow(RangeError)
  })

  it('checks that the text anchor lies in [0, width) x [0, height)', () => {
    expect(isTextAnchorInBounds(GRID, 0, 0)).toBe(true)
    expect(isTextAnchorInBounds(GRID, 9.99, 7.99)).toBe(true)
    expect(isTextAnchorInBounds(GRID, 10, 0)).toBe(false)
    expect(isTextAnchorInBounds(GRID, 0, 8)).toBe(false)
    expect(isTextAnchorInBounds(GRID, -0.1, 1)).toBe(false)
    expect(isTextAnchorInBounds(GRID, 1, Number.NaN)).toBe(false)
  })

  it('assertValidMapText validates id, anchor, content and style', () => {
    expect(() => assertValidMapText(text(), GRID)).not.toThrow()
    expect(() => assertValidMapText(text({ id: '' }), GRID)).toThrow(/id/)
    expect(() => assertValidMapText(text({ x: 10 }), GRID)).toThrow(/outside the map/)
    expect(() => assertValidMapText(text({ content: ' ' }), GRID)).toThrow(/content/)
    expect(() => assertValidMapText(text({ style: style({ fontSize: 2 }) }), GRID)).toThrow(
      RangeError,
    )
  })
})

describe('text style patch and cloning', () => {
  it('applyTextStylePatch merges without mutating the source', () => {
    const source = style()
    const next = applyTextStylePatch(source, { bold: true, align: 'center' })
    expect(next).toEqual({ ...source, bold: true, align: 'center' })
    expect(source).toEqual(DEFAULT_TEXT_STYLE)
    expect(applyTextStylePatch(source, {})).toEqual(source)
    expect(applyTextStylePatch(source, {})).not.toBe(source)
  })

  it('applyTextStylePatch validates the merged result', () => {
    expect(() => applyTextStylePatch(style(), { fontSize: 999 })).toThrow(RangeError)
    expect(() => applyTextStylePatch(style(), { fontFamily: 'comic' as never })).toThrow(RangeError)
    expect(() => applyTextStylePatch(style(), { align: 'justify' as never })).toThrow(RangeError)
  })

  it('createMapText and cloneMapText copy the style object', () => {
    const source = style({ italic: true })
    const created = createMapText(1, 2, 'Hi', source, 't1')
    expect(created).toEqual({ id: 't1', x: 1, y: 2, content: 'Hi', style: source })
    expect(created.style).not.toBe(source)

    const cloned = cloneMapText(created)
    expect(cloned).toEqual(created)
    expect(cloned).not.toBe(created)
    expect(cloned.style).not.toBe(created.style)
  })

  it('createMapText generates a unique id by default', () => {
    expect(createMapText(1, 1, 'A').id).not.toBe(createMapText(1, 1, 'B').id)
  })
})

describe('text layout helpers', () => {
  it('splitTextLines normalizes CRLF and CR into LF', () => {
    expect(splitTextLines('one\ntwo')).toEqual(['one', 'two'])
    expect(splitTextLines('one\r\ntwo\rthree')).toEqual(['one', 'two', 'three'])
    expect(splitTextLines('single')).toEqual(['single'])
  })

  it('textWorldFontSize scales fontSize from DEFAULT_CELL_SIZE', () => {
    expect(DEFAULT_CELL_SIZE).toBe(64)
    expect(textWorldFontSize(style({ fontSize: 32 }))).toBe(0.5)
    expect(textWorldFontSize(style({ fontSize: 64 }))).toBe(1)
  })

  it('textBounds centers the line block vertically around the anchor', () => {
    const single = text({ content: 'AB', style: style({ fontSize: 64 }) })
    // width = 2 chars * 64 * 0.6 = 76.8px / 64 = 1.2 cells; height = 1.25 cells.
    const bounds = textBounds(single)
    expect(bounds.x).toBeCloseTo(5)
    expect(bounds.width).toBeCloseTo(2 * TEXT_CHAR_WIDTH_RATIO)
    expect(bounds.height).toBeCloseTo(TEXT_LINE_HEIGHT)
    expect(bounds.y).toBeCloseTo(4 - TEXT_LINE_HEIGHT / 2)
  })

  it('textBounds offsets horizontally for center/right alignment and grows for multiline', () => {
    const base = text({ content: 'AAAA\nBB', style: style({ fontSize: 64 }) })
    const left = textBounds(base)
    expect(left.width).toBeCloseTo(4 * TEXT_CHAR_WIDTH_RATIO)
    expect(left.height).toBeCloseTo(2 * TEXT_LINE_HEIGHT)

    const center = textBounds({ ...base, style: style({ fontSize: 64, align: 'center' }) })
    expect(center.x).toBeCloseTo(5 - left.width / 2)
    const right = textBounds({ ...base, style: style({ fontSize: 64, align: 'right' }) })
    expect(right.x).toBeCloseTo(5 - left.width)
  })

  it('bold text has wider estimated bounds', () => {
    const regular = textBounds(text({ content: 'AB', style: style({ fontSize: 64 }) }))
    const bold = textBounds(text({ content: 'AB', style: style({ fontSize: 64, bold: true }) }))
    expect(bold.width).toBeGreaterThan(regular.width)
  })

  it('textContainsPoint tests the approximate world bounds', () => {
    const entry = text({ content: 'AB', style: style({ fontSize: 64 }) })
    const bounds = textBounds(entry)
    expect(textContainsPoint(entry, { x: entry.x, y: entry.y })).toBe(true)
    expect(textContainsPoint(entry, { x: bounds.x + 0.01, y: bounds.y + 0.01 })).toBe(true)
    expect(textContainsPoint(entry, { x: bounds.x + bounds.width / 2, y: bounds.y })).toBe(true)
    expect(textContainsPoint(entry, { x: bounds.x - 0.01, y: entry.y })).toBe(false)
    expect(textContainsPoint(entry, { x: entry.x, y: bounds.y + bounds.height + 0.01 })).toBe(false)
    expect(textContainsPoint(entry, { x: entry.x, y: bounds.y - 0.01 })).toBe(false)
  })

  it('right-aligned text extends to the left of the anchor', () => {
    const entry = text({
      x: 5,
      content: 'AB',
      style: style({ fontSize: 64, align: 'right' }),
    })
    expect(textContainsPoint(entry, { x: 4.5, y: entry.y })).toBe(true)
    expect(textContainsPoint(entry, { x: 5.3, y: entry.y })).toBe(false)
  })
})

import { DEFAULT_CELL_SIZE } from '@/config/map.config'
import { newId } from '@/shared/id'
import type { Point } from '@/shared/point'

export const TEXT_ALIGNS = ['left', 'center', 'right'] as const
export type TextAlign = (typeof TEXT_ALIGNS)[number]

export const TEXT_FONT_FAMILIES = ['sans', 'serif', 'mono'] as const
export type TextFontFamily = (typeof TEXT_FONT_FAMILIES)[number]

/**
 * Оформление надписи. `fontSize` — экранные пиксели при базовой клетке
 * `DEFAULT_CELL_SIZE` (64), поэтому при зуме/экспорте текст масштабируется
 * вместе с картой. Выравнивание задаёт положение строк относительно якоря
 * `x`/`y` (по горизонтали), блок строк центрируется по вертикали.
 */
export interface TextStyle {
  readonly fontSize: number
  readonly fontFamily: TextFontFamily
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly align: TextAlign
}

/** Текстовая надпись на карте: якорь в float-мировых клетках. */
export interface MapText {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly content: string
  readonly style: TextStyle
}

export const DEFAULT_TEXT_FONT_SIZE = 24
export const MIN_TEXT_FONT_SIZE = 8
export const MAX_TEXT_FONT_SIZE = 128
export const MAX_TEXT_LENGTH = 200
/** Межстрочный интервал в долях размера шрифта (общий для рендера и рамок). */
export const TEXT_LINE_HEIGHT = 1.25
/** Оценка средней ширины символа в долях размера шрифта (для рамок/хит-теста). */
export const TEXT_CHAR_WIDTH_RATIO = 0.6

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontSize: DEFAULT_TEXT_FONT_SIZE,
  fontFamily: 'sans',
  bold: false,
  italic: false,
  underline: false,
  align: 'left',
}

export const DEFAULT_TEXT_CONTENT_PLACEHOLDER = 'Text'

export function isValidTextFontSize(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_TEXT_FONT_SIZE &&
    value <= MAX_TEXT_FONT_SIZE
  )
}

export function isValidTextAlign(value: unknown): value is TextAlign {
  return typeof value === 'string' && (TEXT_ALIGNS as readonly string[]).includes(value)
}

export function isValidTextFontFamily(value: unknown): value is TextFontFamily {
  return typeof value === 'string' && (TEXT_FONT_FAMILIES as readonly string[]).includes(value)
}

export function isValidTextContent(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT_LENGTH
}

export function isValidTextStyle(value: unknown): value is TextStyle {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const style = value as Record<string, unknown>
  return (
    isValidTextFontSize(style.fontSize) &&
    isValidTextFontFamily(style.fontFamily) &&
    typeof style.bold === 'boolean' &&
    typeof style.italic === 'boolean' &&
    typeof style.underline === 'boolean' &&
    isValidTextAlign(style.align)
  )
}

export function assertValidTextStyle(style: TextStyle): void {
  if (!isValidTextStyle(style)) {
    throw new RangeError('Invalid text style: fontSize/fontFamily/flags/align are invalid')
  }
}

/** Возвращает новый стиль с применёнными полями патча (без изменения исходного). */
export function applyTextStylePatch(style: TextStyle, patch: Partial<TextStyle>): TextStyle {
  const next: TextStyle = {
    fontSize: patch.fontSize ?? style.fontSize,
    fontFamily: patch.fontFamily ?? style.fontFamily,
    bold: patch.bold ?? style.bold,
    italic: patch.italic ?? style.italic,
    underline: patch.underline ?? style.underline,
    align: patch.align ?? style.align,
  }
  assertValidTextStyle(next)
  return next
}

/** Якорь надписи должен лежать внутри поля карты (float-клетки). */
export function isTextAnchorInBounds(
  grid: { readonly width: number; readonly height: number },
  x: number,
  y: number,
): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 0 &&
    y >= 0 &&
    x < grid.width &&
    y < grid.height
  )
}

export function assertValidMapText(
  text: MapText,
  grid: { readonly width: number; readonly height: number },
): void {
  if (typeof text.id !== 'string' || text.id.length === 0) {
    throw new RangeError('Text id must be a non-empty string')
  }
  if (!isTextAnchorInBounds(grid, text.x, text.y)) {
    throw new RangeError(`Text ${text.id} anchor (${text.x}, ${text.y}) is outside the map`)
  }
  if (!isValidTextContent(text.content)) {
    throw new RangeError(
      `Text ${text.id} content must be non-empty and at most ${MAX_TEXT_LENGTH} characters`,
    )
  }
  assertValidTextStyle(text.style)
}

export function createMapText(
  x: number,
  y: number,
  content: string,
  style: TextStyle = DEFAULT_TEXT_STYLE,
  id: string = newId(),
): MapText {
  return { id, x, y, content, style: { ...style } }
}

export function cloneMapText(text: MapText): MapText {
  return { id: text.id, x: text.x, y: text.y, content: text.content, style: { ...text.style } }
}

/** Строки надписи; CRLF/CR нормализуются в LF. */
export function splitTextLines(content: string): readonly string[] {
  return content.replace(/\r\n?/g, '\n').split('\n')
}

/** Размер шрифта в мировых клетках (для рамок и попадания). */
export function textWorldFontSize(style: TextStyle): number {
  return style.fontSize / DEFAULT_CELL_SIZE
}

export interface TextWorldBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Приближённые границы надписи в мировых клетках: по строкам, якорю и
 * выравниванию. Нужны для рамки выделения, хит-теста и позиции всплывающей
 * панели; точные метрики шрифта знает только canvas.
 */
export function textBounds(text: MapText): TextWorldBounds {
  const lines = splitTextLines(text.content)
  const fontSize = textWorldFontSize(text.style)
  const boldFactor = text.style.bold ? 1.05 : 1
  const charWidth = fontSize * TEXT_CHAR_WIDTH_RATIO * boldFactor
  const maxChars = lines.reduce((max, line) => Math.max(max, Array.from(line).length), 0)
  const width = maxChars * charWidth
  const height = lines.length * fontSize * TEXT_LINE_HEIGHT
  const alignOffset = text.style.align === 'center' ? 0.5 : text.style.align === 'right' ? 1 : 0
  return {
    x: text.x - width * alignOffset,
    y: text.y - height / 2,
    width,
    height,
  }
}

export function textContainsPoint(text: MapText, point: Point): boolean {
  const bounds = textBounds(text)
  return (
    point.x >= bounds.x &&
    point.x <= bounds.x + bounds.width &&
    point.y >= bounds.y &&
    point.y <= bounds.y + bounds.height
  )
}

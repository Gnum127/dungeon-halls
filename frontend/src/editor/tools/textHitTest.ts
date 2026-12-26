import { textContainsPoint } from '../model/text'
import type { MapText } from '../model/text'
import type { Point } from '@/shared/point'

/**
 * Хит-тест надписей в мировых координатах: верхняя (нарисованная последней)
 * надпись, чьи приближённые границы содержат точку; иначе null. Чистая функция.
 */
export function topmostTextAt(texts: readonly MapText[], point: Point): MapText | null {
  for (let i = texts.length - 1; i >= 0; i -= 1) {
    if (textContainsPoint(texts[i], point)) return texts[i]
  }
  return null
}

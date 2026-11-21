import { snapToHalfGrid } from '../model/snap'
import type { Point } from '@/shared/point'

/**
 * Концы двери по двум кликам: обе точки привязываются к полной полуклеточной
 * сетке 0.5 (середины рёбер + центр клетки), независимо от покрытия (этап 33).
 * Дверь НЕ магнитится к стене — разрыв стены делает `wallRuns` по факту
 * пересечения. Чистая функция для тестов.
 */
export function doorEndpoints(startWorld: Point, endWorld: Point): { a: Point; b: Point } {
  return {
    a: snapToHalfGrid(startWorld),
    b: snapToHalfGrid(endWorld),
  }
}

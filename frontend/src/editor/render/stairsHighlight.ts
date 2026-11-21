import { HIGHLIGHT_COLOR } from './colors'
import type { Point } from '@/shared/point'
import type { Viewport } from './viewport'

/**
 * Подсветка выделенной лестницы: замкнутый контур цветом выделения + три
 * точки-хендла на управляющих вершинах (start/base/end, этап 34). Вынесено из
 * CanvasView ради тестируемости (единая точка отрисовки выделения лестницы).
 */
export function drawStairsSelection(
  ctx: CanvasRenderingContext2D,
  polygon: readonly Point[],
  viewport: Viewport,
): void {
  if (polygon.length < 3) return
  ctx.save()
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.lineWidth = 2
  ctx.beginPath()
  polygon.forEach((point, index) => {
    const x = point.x * viewport.cellSize - viewport.offsetX
    const y = point.y * viewport.cellSize - viewport.offsetY
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.stroke()

  // Три управляющие точки (первые три вершины контура) — квадратные хендлы.
  const handle = Math.max(5, viewport.cellSize * 0.16)
  ctx.fillStyle = HIGHLIGHT_COLOR
  for (const point of polygon.slice(0, 3)) {
    const x = point.x * viewport.cellSize - viewport.offsetX
    const y = point.y * viewport.cellSize - viewport.offsetY
    ctx.fillRect(x - handle / 2, y - handle / 2, handle, handle)
  }
  ctx.restore()
}

import { HIGHLIGHT_COLOR, HIGHLIGHT_FILL_COLOR } from './colors'
import { resizeHandlePoints, rotationHandlePoint } from '../model/selection'
import { textBounds } from '../model/text'
import type { MapText } from '../model/text'
import type { MapModel } from '../model/types'
import type { Viewport } from './viewport'

/** Толщина рамки выделения в экранных пикселях. */
const FRAME_WIDTH = 2

/**
 * Рамка выделенного объекта по footprint'у + четыре угловых хендла ресайза
 * (этап 28). Рисуется поверх самих объектов, в экранных координатах.
 */
export function drawObjectSelection(
  ctx: CanvasRenderingContext2D,
  object: MapModel['objects'][number],
  viewport: Viewport,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  const w = (object.scale?.w ?? 1) * cellSize
  const h = (object.scale?.h ?? 1) * cellSize
  const x = object.x * cellSize - offsetX
  const y = object.y * cellSize - offsetY

  ctx.save()
  // Полупрозрачная заливка — выделенная область яснее на любом покрытии.
  ctx.fillStyle = HIGHLIGHT_FILL_COLOR
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.lineWidth = FRAME_WIDTH
  ctx.strokeRect(x, y, w, h)

  const handle = Math.max(5, cellSize * 0.16)
  ctx.fillStyle = HIGHLIGHT_COLOR
  for (const point of Object.values(resizeHandlePoints(object))) {
    const hx = point.x * cellSize - offsetX
    const hy = point.y * cellSize - offsetY
    ctx.fillRect(hx - handle / 2, hy - handle / 2, handle, handle)
  }

  // Хендл поворота над объектом: кружок на ножке от центра верхней грани.
  const rotation = rotationHandlePoint(object, cellSize)
  const rx = rotation.x * cellSize - offsetX
  const ry = rotation.y * cellSize - offsetY
  ctx.beginPath()
  ctx.moveTo(x + w / 2, y)
  ctx.lineTo(rx, ry)
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(rx, ry, handle / 2 + 1, 0, Math.PI * 2)
  ctx.fillStyle = HIGHLIGHT_FILL_COLOR
  ctx.fill()
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.stroke()
  ctx.restore()
}

/** Подсветка выделенной двери: полоса по отрезку `a`–`b` + хендлы на концах. */
export function drawDoorSelection(
  ctx: CanvasRenderingContext2D,
  door: MapModel['doors'][number],
  viewport: Viewport,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  ctx.save()
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.lineWidth = FRAME_WIDTH
  ctx.beginPath()
  ctx.moveTo(door.a.x * cellSize - offsetX, door.a.y * cellSize - offsetY)
  ctx.lineTo(door.b.x * cellSize - offsetX, door.b.y * cellSize - offsetY)
  ctx.stroke()

  const handle = Math.max(5, cellSize * 0.16)
  ctx.fillStyle = HIGHLIGHT_COLOR
  for (const point of [door.a, door.b]) {
    ctx.fillRect(
      point.x * cellSize - offsetX - handle / 2,
      point.y * cellSize - offsetY - handle / 2,
      handle,
      handle,
    )
  }
  ctx.restore()
}

/**
 * Подсветка выделенной надписи (этап 37): рамка по приближённым границам
 * текста (как в `textBounds`) и маленький маркер якоря. Хендлов ресайза и
 * поворота у текста нет — он перетаскивается целиком.
 */
export function drawTextSelection(
  ctx: CanvasRenderingContext2D,
  text: MapText,
  viewport: Viewport,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  const bounds = textBounds(text)
  const x = bounds.x * cellSize - offsetX
  const y = bounds.y * cellSize - offsetY
  const w = bounds.width * cellSize
  const h = bounds.height * cellSize

  ctx.save()
  ctx.fillStyle = HIGHLIGHT_FILL_COLOR
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = HIGHLIGHT_COLOR
  ctx.lineWidth = FRAME_WIDTH
  ctx.strokeRect(x, y, w, h)

  const marker = Math.max(4, cellSize * 0.12)
  const anchorX = text.x * cellSize - offsetX
  const anchorY = text.y * cellSize - offsetY
  ctx.fillStyle = HIGHLIGHT_COLOR
  ctx.beginPath()
  ctx.arc(anchorX, anchorY, marker / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

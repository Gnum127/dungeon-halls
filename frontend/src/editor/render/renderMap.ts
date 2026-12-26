import { isKnownKind, OBJECT_COLORS } from '../model/objects'
import { regionBounds } from '../model/regions'
import { gridPoints } from '../model/coverage'
import { doorLength, DOOR_THICKNESS_FRACTION } from '../model/doors'
import { TEXT_LINE_HEIGHT, splitTextLines, textWorldFontSize } from '../model/text'
import type { MapText, TextFontFamily } from '../model/text'
import type { WallSegment } from '../model/wallSegments'
import type { MapModel } from '../model/types'
import type { TerrainRegion } from '../model/regions'
import type { StairsPolygon } from '../model/stairs'
import type { Point } from '@/shared/point'
import type { TextureRenderContext } from './sprites/loader'
import {
  CANVAS_BACKGROUND_COLOR,
  DOOR_FILL_COLOR,
  EMPTY_GRID_POINT_COLOR,
  EMPTY_GRID_POINT_RADIUS_SCALE,
  FALLBACK_OBJECT_COLOR,
  GRID_LINE_COLOR,
  GRID_LINE_UNDERLAY_COLOR,
  GRID_LINE_UNDERLAY_WIDTH,
  GRID_LINE_WIDTH,
  GRID_POINT_COLOR,
  GRID_POINT_RADIUS,
  LIGHT_GLOW_COLOR,
  LIGHT_MARKER_COLOR,
  OBJECT_OUTLINE_COLOR,
  STAIRS_FILL_COLOR,
  STAIRS_OUTLINE_COLOR,
  STAIRS_STEP_COLOR,
  TEXT_FILL_COLOR,
  TEXT_OUTLINE_COLOR,
  TILE_COLORS,
  WALL_COLOR,
} from './colors'
import {
  cellCenterAt,
  DOOR_GAP_CLEARANCE,
  stairsStepSegments,
  visibleCellRange,
  wallRuns,
} from './geometry'
import { pickIndexFromCoords } from '@/shared/random'
import { DEFAULT_CELL_SIZE } from '@/config/map.config'
import type { Viewport } from './viewport'

export interface RenderMapOptions {
  /** false = не рисовать свет (печать по чекбоксу); по умолчанию свет есть. */
  readonly includeLight?: boolean
}

/**
 * Верхний предел числа плиток текстуры на один регион: страховка от абсурдно
 * малого `size` в манифесте (иначе тайлинг мог бы «подвесить» канву). При
 * превышении регион остаётся с цветной заливкой.
 */
export const MAX_TEXTURE_TILES_PER_REGION = 20_000

/**
 * Изображение объекта (этап 32): `imageId` экземпляра — всегда конкретный слаг
 * варианта, ключ `objectTextures` манифеста. Нет атласа/записи — undefined
 * (= цветной свотч в `drawObject`).
 */
function resolveObjectImage(
  textures: TextureRenderContext | undefined,
  object: MapModel['objects'][number],
): HTMLImageElement | undefined {
  return textures?.objectTextures[object.imageId]
}

/**
 * Единственная точка рендера карты: чистая функция от модели и вьюпорта.
 * Порядок слоёв: фон → регионы (по zOrder) → лестницы → линии сетки → точки
 * сетки → объекты → стены → двери → свет. Текстуры всегда с fallback на цвет:
 * отсутствие атласа/текстуры = цветная плитка/свотч.
 *
 * Контракт: вызывающий обязан выставить ctx.setTransform(dpr,…) и передать
 * viewport в CSS-пикселях; renderMap работает в CSS-координатах.
 */
export function renderMap(
  ctx: CanvasRenderingContext2D,
  model: MapModel,
  viewport: Viewport,
  textures?: TextureRenderContext,
  options?: RenderMapOptions,
): void {
  const { width, height } = viewport

  ctx.fillStyle = CANVAS_BACKGROUND_COLOR
  ctx.fillRect(0, 0, width, height)

  const sortedRegions = [...model.regions].sort((a, b) => a.zOrder - b.zOrder)
  for (const region of sortedRegions) {
    drawRegion(ctx, region, viewport, textures)
  }

  for (const stairs of model.stairs) {
    drawStairs(ctx, stairs, viewport)
  }

  drawGridLines(ctx, model, viewport)
  drawGridPoints(ctx, model, viewport)

  for (const object of model.objects) {
    drawObject(ctx, object, viewport, textures)
  }

  for (const wall of model.walls) {
    drawWall(ctx, wall, model.doors, viewport)
  }

  for (const door of model.doors) {
    drawDoor(ctx, door, viewport, textures)
  }

  if (options?.includeLight !== false) {
    drawLights(ctx, model, viewport)
  }

  // Надписи — поверх всех слоёв (включая свет), чтобы текст всегда читался.
  for (const text of model.texts) {
    drawText(ctx, text, viewport)
  }
}

/** Трассирует замкнутый путь произвольного полигона в экранных координатах (fill/clip). */
function tracePolygonPoints(
  ctx: CanvasRenderingContext2D,
  polygon: readonly Point[],
  viewport: Viewport,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  ctx.beginPath()
  polygon.forEach((point, index) => {
    const x = point.x * cellSize - offsetX
    const y = point.y * cellSize - offsetY
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
}

/**
 * Заливка полигона региона цветом (fallback) + тайлинг текстуры поверх, если
 * загружена. Текстура привязана к миру: ассет `size`px = `size / DEFAULT_CELL_SIZE`
 * клеткам, поэтому на экране плитка масштабируется с зумом
 * (`worldSize * viewport.cellSize`), а фаза тайлинга выровнена по мировому нулю
 * (рисунок согласован между регионами и независим от вьюпорта). При абсурдно
 * большом числе плиток регион остаётся с цветной заливкой.
 */
function drawRegion(
  ctx: CanvasRenderingContext2D,
  region: TerrainRegion,
  viewport: Viewport,
  textures?: TextureRenderContext,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  tracePolygonPoints(ctx, region.polygon, viewport)
  ctx.fillStyle = TILE_COLORS[region.tileType] ?? CANVAS_BACKGROUND_COLOR
  ctx.fill()

  const texture = textures?.tileTextures[region.tileType]
  if (!texture) return
  const { image, size, pool } = texture
  // Ассет = size/REF клеток; на экране плитка масштабируется с зумом.
  const worldSize = size / DEFAULT_CELL_SIZE
  const screenSize = worldSize * cellSize
  const bounds = regionBounds(region)
  const startCol = Math.floor(bounds.minX / worldSize)
  const startRow = Math.floor(bounds.minY / worldSize)
  const endCol = Math.ceil(bounds.maxX / worldSize)
  const endRow = Math.ceil(bounds.maxY / worldSize)
  if ((endCol - startCol) * (endRow - startRow) > MAX_TEXTURE_TILES_PER_REGION) return

  // Путь полигона ещё активен после fill(): clip() обрезает тайлинг по региону.
  ctx.save()
  ctx.clip()
  for (let row = startRow; row < endRow; row += 1) {
    for (let col = startCol; col < endCol; col += 1) {
      // Пул: вариант выбирается детерминированно по координате текстурной плитки.
      const variant =
        pool && pool.length > 0 ? pool[pickIndexFromCoords(col, row, pool.length)] : image
      ctx.drawImage(
        variant,
        col * screenSize - offsetX,
        row * screenSize - offsetY,
        screenSize,
        screenSize,
      )
    }
  }
  ctx.restore()
}

/**
 * Лестница: полупрозрачная заливка области + контур + поперечные линии-ступени.
 * Ось — от середины базы (p0–p1) к середине дальнего края (p2–p3), ступени
 * перпендикулярны оси и обрезаны по контуру. Для полигонов ≠4 вершин —
 * горизонтальный фолбэк по bounding box.
 */
function drawStairs(
  ctx: CanvasRenderingContext2D,
  stairs: StairsPolygon,
  viewport: Viewport,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  const polygon = stairs.polygon
  if (polygon.length < 3) return

  // Порядок как в SVG: заливка → ступени (обрезаны контуром) → контур поверх.
  ctx.save()
  tracePolygonPoints(ctx, polygon, viewport)
  ctx.fillStyle = STAIRS_FILL_COLOR
  ctx.fill()
  ctx.clip()

  ctx.strokeStyle = STAIRS_STEP_COLOR
  ctx.lineWidth = Math.max(1, cellSize * 0.05)
  for (const segment of stairsStepSegments(polygon)) {
    ctx.beginPath()
    ctx.moveTo(segment.a.x * cellSize - offsetX, segment.a.y * cellSize - offsetY)
    ctx.lineTo(segment.b.x * cellSize - offsetX, segment.b.y * cellSize - offsetY)
    ctx.stroke()
  }
  ctx.restore()

  // Контур — вне клипа и в своём save/restore, чтобы стили не утекали дальше.
  ctx.save()
  tracePolygonPoints(ctx, polygon, viewport)
  ctx.strokeStyle = STAIRS_OUTLINE_COLOR
  ctx.lineWidth = Math.max(1.5, cellSize * 0.06)
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

/**
 * Линии сетки (этап 29): белая подложка шире, тёмная линия поверх неё —
 * белые стыки перекрыты тёмной, сетка контрастна на любом покрытии. Рисуются
 * поверх текстур ландшафта и лестниц, ПОД точками сетки и объектами. Линии
 * проходят по границам видимых клеток (как точки — по углам).
 */
function drawGridLines(ctx: CanvasRenderingContext2D, model: MapModel, viewport: Viewport): void {
  const { cellSize, offsetX, offsetY } = viewport
  const { width: cols, height: rows } = model.grid
  const { firstCol, lastCol, firstRow, lastRow } = visibleCellRange(viewport, cols, rows)
  const left = firstCol * cellSize - offsetX
  const top = firstRow * cellSize - offsetY
  const right = (lastCol + 1) * cellSize - offsetX
  const bottom = (lastRow + 1) * cellSize - offsetY

  ctx.save()
  const strokeGrid = (color: string, lineWidth: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.beginPath()
    for (let col = firstCol; col <= lastCol + 1; col += 1) {
      const x = col * cellSize - offsetX
      ctx.moveTo(x, top)
      ctx.lineTo(x, bottom)
    }
    for (let row = firstRow; row <= lastRow + 1; row += 1) {
      const y = row * cellSize - offsetY
      ctx.moveTo(left, y)
      ctx.lineTo(right, y)
    }
    ctx.stroke()
  }

  strokeGrid(GRID_LINE_UNDERLAY_COLOR, GRID_LINE_UNDERLAY_WIDTH)
  strokeGrid(GRID_LINE_COLOR, GRID_LINE_WIDTH)
  ctx.restore()
}

/**
 * Точечная сетка: точки в углах клеток. Покрытые — ярче и крупнее
 * (`gridPoints.covered`), свободное поле — тусклые уменьшенные точки
 * (`gridPoints.empty`). Радиус постоянный (экранные пиксели), не зависит от зума.
 */
function drawGridPoints(ctx: CanvasRenderingContext2D, model: MapModel, viewport: Viewport): void {
  const { cellSize, offsetX, offsetY } = viewport
  const { width: cols, height: rows } = model.grid
  const range = visibleCellRange(viewport, cols, rows)

  const drawPoints = (points: readonly Point[], radius: number) => {
    for (const point of points) {
      ctx.beginPath()
      ctx.arc(point.x * cellSize - offsetX, point.y * cellSize - offsetY, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const { covered, empty } = gridPoints(model, range)

  ctx.fillStyle = GRID_POINT_COLOR
  drawPoints(covered, GRID_POINT_RADIUS)
  ctx.fillStyle = EMPTY_GRID_POINT_COLOR
  drawPoints(empty, GRID_POINT_RADIUS * EMPTY_GRID_POINT_RADIUS_SCALE)
}

function drawObject(
  ctx: CanvasRenderingContext2D,
  object: MapModel['objects'][number],
  viewport: Viewport,
  textures?: TextureRenderContext,
): void {
  const { width, height, cellSize, offsetX, offsetY } = viewport
  // x/y — float-координата левого-верхнего угла в мировых клетках.
  const scaleX = object.scale?.w ?? 1
  const scaleY = object.scale?.h ?? 1
  const w = cellSize * scaleX
  const h = cellSize * scaleY
  const cx = object.x * cellSize + w / 2 - offsetX
  const cy = object.y * cellSize + h / 2 - offsetY
  if (
    cx < -cellSize * 3 ||
    cx > width + cellSize * 3 ||
    cy < -cellSize * 3 ||
    cy > height + cellSize * 3
  ) {
    return
  }
  const rotation = object.rotation ?? 0
  const image = resolveObjectImage(textures, object)

  ctx.save()
  ctx.translate(cx, cy)
  if (rotation !== 0) {
    ctx.rotate((rotation * Math.PI) / 180)
  }

  if (image) {
    ctx.drawImage(image, -w / 2, -h / 2, w, h)
  } else {
    const baseRadius = Math.max(3, cellSize * 0.3)
    const rx = baseRadius * scaleX
    const ry = baseRadius * scaleY
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = isKnownKind(object.kindId)
      ? OBJECT_COLORS[object.kindId]
      : FALLBACK_OBJECT_COLOR
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = OBJECT_OUTLINE_COLOR
    ctx.stroke()
  }

  ctx.restore()
}

/**
 * Стена одним проходом (этап 31): тело толщиной `thickness` чёрным цветом, без
 * отдельного контура. Замкнутый контур — одним путём. Проёмы дверей вырезают
 * интервал стены плюс зазор (`DOOR_GAP_CLEARANCE`).
 */
function drawWall(
  ctx: CanvasRenderingContext2D,
  wall: WallSegment,
  doors: MapModel['doors'],
  viewport: Viewport,
): void {
  if (wall.points.length < 2) return
  const { cellSize, offsetX, offsetY } = viewport
  const lineWidth = Math.max(2, wall.thickness * cellSize)
  const runs = wallRuns(wall, doors, DOOR_GAP_CLEARANCE)

  ctx.lineCap = 'round'
  // Скруглённые углы: у замкнутого контура нет концов — только стыки.
  ctx.lineJoin = 'round'
  ctx.strokeStyle = WALL_COLOR
  ctx.lineWidth = lineWidth

  for (const run of runs) {
    ctx.beginPath()
    ctx.moveTo(run[0].x * cellSize - offsetX, run[0].y * cellSize - offsetY)
    for (let i = 1; i < run.length; i += 1) {
      ctx.lineTo(run[i].x * cellSize - offsetX, run[i].y * cellSize - offsetY)
    }
    const first = run[0]
    const last = run[run.length - 1]
    if (first.x === last.x && first.y === last.y) ctx.closePath()
    ctx.stroke()
  }
}

/**
 * Дверь — самостоятельный проём: створка всегда закрыта и лежит на отрезке
 * `a`–`b`. Рисуется текстурой варианта (`objectTextures[imageId]`, этап 33);
 * при отсутствии записи — жирная заливка по проёму.
 */
function drawDoor(
  ctx: CanvasRenderingContext2D,
  door: MapModel['doors'][number],
  viewport: Viewport,
  textures?: TextureRenderContext,
): void {
  const { cellSize, offsetX, offsetY } = viewport
  const thickness = Math.max(4, cellSize * DOOR_THICKNESS_FRACTION)
  const length = doorLength(door) * cellSize
  const angle = Math.atan2(door.b.y - door.a.y, door.b.x - door.a.x)

  ctx.save()
  ctx.translate(door.a.x * cellSize - offsetX, door.a.y * cellSize - offsetY)
  ctx.rotate(angle)

  const image = textures?.objectTextures[door.imageId]
  ctx.fillStyle = DOOR_FILL_COLOR
  if (image) {
    ctx.drawImage(image, 0, -thickness / 2, length, thickness)
  } else {
    ctx.fillRect(0, -thickness / 2, length, thickness)
  }

  ctx.restore()
}

/** Толщина белой обводки букв в долях экранного размера шрифта (минимум 2px). */
export const TEXT_OUTLINE_WIDTH_RATIO = 0.16
/** Толщина чёрной линии подчёркивания в долях размера шрифта (минимум 1px). */
export const TEXT_UNDERLINE_WIDTH_RATIO = 0.08
/** Смещение линии подчёркивания вниз от центра строки (доли размера шрифта). */
export const TEXT_UNDERLINE_OFFSET_RATIO = 0.42

/** Системные стеки шрифтов (без внешних зависимостей и загрузки веб-шрифтов). */
export const TEXT_FONT_STACKS: Record<TextFontFamily, string> = {
  sans: 'system-ui, "Segoe UI", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Consolas, "Courier New", monospace',
}

/** CSS-строка `font` для надписи; размер — экранные px (`fontSize` при базовой клетке). */
export function textFontString(text: MapText, screenFontSize: number): string {
  const italic = text.style.italic ? 'italic ' : ''
  const weight = text.style.bold ? '700 ' : '400 '
  return `${italic}${weight}${screenFontSize}px ${TEXT_FONT_STACKS[text.style.fontFamily]}`
}

/**
 * Надпись: многострочный текст с якорем в float-клетках. Блок строк
 * центрируется по вертикали относительно якоря, `align` задаёт выравнивание
 * строк по горизонтали. Сначала белая обводка-контур (`strokeText`, острые
 * стыки miter), затем чёрная заливка (`fillText`) — без фоновой плашки.
 * Подчёркивание рисуется вручную по `measureText` (canvas его не умеет):
 * белая подложка в первом проходе, чёрная линия во втором.
 */
function drawText(ctx: CanvasRenderingContext2D, text: MapText, viewport: Viewport): void {
  const { cellSize, offsetX, offsetY } = viewport
  const lines = splitTextLines(text.content)
  if (lines.length === 0) return

  const screenFontSize = textWorldFontSize(text.style) * cellSize
  if (!Number.isFinite(screenFontSize) || screenFontSize <= 0) return

  const anchorX = text.x * cellSize - offsetX
  const anchorY = text.y * cellSize - offsetY
  const lineHeight = screenFontSize * TEXT_LINE_HEIGHT
  const top = anchorY - ((lines.length - 1) * lineHeight) / 2
  const outlineWidth = Math.max(2, screenFontSize * TEXT_OUTLINE_WIDTH_RATIO)
  const underlineWidth = Math.max(1, screenFontSize * TEXT_UNDERLINE_WIDTH_RATIO)
  const underlineOffset = screenFontSize * TEXT_UNDERLINE_OFFSET_RATIO

  const lineX = (width: number): number => {
    if (text.style.align === 'center') return anchorX - width / 2
    if (text.style.align === 'right') return anchorX - width
    return anchorX
  }

  ctx.save()
  ctx.font = textFontString(text, screenFontSize)
  ctx.textAlign =
    text.style.align === 'center' ? 'center' : text.style.align === 'right' ? 'right' : 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'miter'
  ctx.miterLimit = 2

  const measureUnderline = (
    line: string,
    y: number,
  ): { left: number; right: number; y: number } => {
    const width = ctx.measureText(line).width
    return { left: lineX(width), right: lineX(width) + width, y: y + underlineOffset }
  }

  // Проход 1: белый контур букв (и подложка подчёркивания).
  ctx.strokeStyle = TEXT_OUTLINE_COLOR
  ctx.lineWidth = outlineWidth
  lines.forEach((line, index) => {
    if (line.length === 0) return
    const y = top + index * lineHeight
    ctx.strokeText(line, anchorX, y)
    if (text.style.underline) {
      const segment = measureUnderline(line, y)
      ctx.beginPath()
      ctx.moveTo(segment.left, segment.y)
      ctx.lineTo(segment.right, segment.y)
      ctx.stroke()
    }
  })

  // Проход 2: чёрная заливка букв (и тонкое подчёркивание).
  ctx.fillStyle = TEXT_FILL_COLOR
  ctx.strokeStyle = TEXT_FILL_COLOR
  ctx.lineWidth = underlineWidth
  lines.forEach((line, index) => {
    if (line.length === 0) return
    const y = top + index * lineHeight
    ctx.fillText(line, anchorX, y)
    if (text.style.underline) {
      const segment = measureUnderline(line, y)
      ctx.beginPath()
      ctx.moveTo(segment.left, segment.y)
      ctx.lineTo(segment.right, segment.y)
      ctx.stroke()
    }
  })
  ctx.restore()
}

/** Свечение (полупрозрачный круг) + маркер источника; поверх остального. */
function drawLights(ctx: CanvasRenderingContext2D, model: MapModel, viewport: Viewport): void {
  if (model.lights.length === 0) return
  const { cellSize, offsetX, offsetY } = viewport
  const marker = Math.max(3, Math.round(cellSize * 0.12))
  for (const light of model.lights) {
    const center = cellCenterAt(light.x, light.y, cellSize)
    const cx = center.x - offsetX
    const cy = center.y - offsetY
    ctx.fillStyle = LIGHT_GLOW_COLOR
    ctx.beginPath()
    ctx.arc(cx, cy, light.radius * cellSize, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = LIGHT_MARKER_COLOR
    ctx.beginPath()
    ctx.arc(cx, cy, marker, 0, Math.PI * 2)
    ctx.fill()
  }
}

import { renderMap } from '../render/renderMap'
import { mapPixelBounds } from '../render/geometry'
import type { TextureRenderContext } from '../render/sprites/loader'
import type { MapModel } from '../model/types'
import type { PageRect } from '../print/pages'

/** 1 клетка = 64px: печатный масштаб, независимый от экранного зума. */
export const EXPORT_CELL_SIZE = 64

/** Предел стороны offscreen-canvas (лимит Chromium 16384). */
const MAX_EXPORT_SIDE = 16384

/**
 * Безопасный предел площади offscreen-canvas (≈256 МБ RGBA). Карта 200×200 при
 * 64px даёт 163 Млн px (~655 МБ) — браузер молча отдаёт чёрный PNG (этап 36),
 * поэтому площадь ограничена, а `exportMapToPng` при необходимости снижает
 * масштаб.
 */
export const MAX_EXPORT_AREA = 67_108_864

/** Минимальный масштаб автоснижения при PNG-экспорте (px на клетку). */
export const MIN_EXPORT_CELL_SIZE = 8

/** Помещается ли карта в лимиты offscreen-canvas при заданном масштабе. */
function exportFits(widthCells: number, heightCells: number, cellSize: number): boolean {
  const width = Math.ceil(widthCells * cellSize)
  const height = Math.ceil(heightCells * cellSize)
  return width <= MAX_EXPORT_SIDE && height <= MAX_EXPORT_SIDE && width * height <= MAX_EXPORT_AREA
}

/**
 * Подбирает масштаб экспорта не больше `base`, при котором карта влезает в
 * лимиты canvas (снижение вдвое до `MIN_EXPORT_CELL_SIZE`). null — карта не
 * влезает даже при минимальном масштабе.
 */
export function fitExportCellSize(
  widthCells: number,
  heightCells: number,
  base = EXPORT_CELL_SIZE,
): number | null {
  for (let cellSize = base; cellSize >= MIN_EXPORT_CELL_SIZE; cellSize /= 2) {
    if (exportFits(widthCells, heightCells, cellSize)) return cellSize
  }
  return null
}

/** Страховка от невалидного окна страницы: отрицательный сдвиг молча
 * обрезал бы карту. Источник страниц — paginateMap, но API публичный. */
function validatePage(page: PageRect): void {
  requireNonNegative(page.col, 'col')
  requireNonNegative(page.row, 'row')
  requirePositive(page.cols, 'cols')
  requirePositive(page.rows, 'rows')
}

function requireNonNegative(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`Invalid ${name}: ${value}`)
  }
}

function requirePositive(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`Invalid ${name}: ${value}`)
  }
}

export interface PageSize {
  readonly cols: number
  readonly rows: number
}

export interface RenderToCanvasOptions {
  /**
   * Страница печати: окно клеток карты, попадающее на лист (square).
   * Контент прижат к левому верхнему углу холста.
   */
  readonly page?: PageRect
  /**
   * Полный размер страницы в клетках: холст всегда размера страницы,
   * неполная последняя колонка/ряд дают ПОЛЯ, а не уменьшенный холст
   * (иначе страницы растянутся до разного масштаба при печати).
   * По умолчанию — размер самой страницы (page.cols × page.rows).
   */
  readonly pageSize?: PageSize
  /** Свет в печать по чекбоксу; по умолчанию рисуется как на экране. */
  readonly includeLight?: boolean
}

/**
 * Рендерит карту в offscreen canvas и отдаёт PNG через тот же renderMap,
 * что и на экране. Сетка сохраняется для печати. Атлас текстур опционален:
 * недоступен/неполон — экспорт цветами, без ожидания и ошибок.
 */
export function exportMapToPng(
  model: MapModel,
  cellSize = EXPORT_CELL_SIZE,
  textures?: TextureRenderContext,
): Promise<Blob> {
  // Автоснижение масштаба: карта не влезает в лимиты canvas при печатном
  // 64px/клетку — экспортируем в меньшем масштабе, а не чёрным PNG (этап 36).
  const fitted = fitExportCellSize(model.grid.width, model.grid.height, cellSize)
  if (fitted === null) {
    return Promise.reject(new RangeError('Map is too large to export as PNG'))
  }
  return new Promise((resolve, reject) => {
    const canvas = renderToCanvas(model, fitted, textures)
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG encoding failed'))
    }, 'image/png')
  })
}

/**
 * Рендер карты в offscreen canvas: общая точка для PNG- и PDF-экспорта.
 * Без options рендерится вся карта целиком; с options.page — одна страница
 * печати (клетки страницы, лимиты canvas считаются ОТ РАЗМЕРА СТРАНИЦЫ,
 * поэтому огромная карта не мешает маленькой странице).
 * Бросает RangeError при превышении лимитов canvas.
 */
export function renderToCanvas(
  model: MapModel,
  cellSize = EXPORT_CELL_SIZE,
  textures?: TextureRenderContext,
  options?: RenderToCanvasOptions,
): HTMLCanvasElement {
  const page = options?.page
  let width: number
  let height: number
  let offsetX = 0
  let offsetY = 0
  if (page) {
    validatePage(page)
    const pageSize = options?.pageSize
    if (pageSize) {
      requirePositive(pageSize.cols, 'pageSize.cols')
      requirePositive(pageSize.rows, 'pageSize.rows')
      if (pageSize.cols < page.cols || pageSize.rows < page.rows) {
        // Страница меньше окна клеток молча обрезала бы контент при печати.
        throw new RangeError('pageSize must not be smaller than the page window')
      }
    }
    width = Math.ceil((pageSize?.cols ?? page.cols) * cellSize)
    height = Math.ceil((pageSize?.rows ?? page.rows) * cellSize)
    offsetX = page.col * cellSize
    offsetY = page.row * cellSize
  } else {
    // Габариты карты: холст равен grid.width/height клеткам.
    const bounds = mapPixelBounds(model.grid.width, model.grid.height, cellSize)
    width = Math.ceil(bounds.width)
    height = Math.ceil(bounds.height)
  }
  // Большие canvas браузеры молча не растеризуют (чёрный PNG) — отказываем
  // заранее с причиной. Ограничены и сторона (16384), и площадь: карта 200×200
  // при 64px (163 Млн px) отдавала чёрный файл (этап 36) — уменьшайте масштаб
  // (`fitExportCellSize`/`exportMapToPng`).
  const area = width * height
  if (width > MAX_EXPORT_SIDE || height > MAX_EXPORT_SIDE || area > MAX_EXPORT_AREA) {
    throw new RangeError(
      `Export size ${width}x${height} exceeds canvas limits (max side ${MAX_EXPORT_SIDE}, max area ${MAX_EXPORT_AREA})`,
    )
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D context is unavailable')
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  renderMap(ctx, model, { width, height, cellSize, offsetX, offsetY }, textures, {
    includeLight: options?.includeLight,
  })
  return canvas
}

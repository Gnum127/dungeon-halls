/**
 * Габариты и лимиты карты. Вынесены в отдельный модуль, чтобы автор мог
 * быстро менять дефолтные размеры без правок по коду.
 *
 * `MAX_MAP_SIZE` — верхняя граница измерения карты (векторная модель v6).
 * `MAX_MAP_DIMENSION` (300) в `shared/tiles.ts` — отдельный лимит генераторов
 * локаций (клеточная сетка `TileGrid`).
 */
export const DEFAULT_MAP_WIDTH = 200

export const DEFAULT_MAP_HEIGHT = 200

/** Верхняя граница любого измерения карты (клеток). */
export const MAX_MAP_SIZE = 1000

/** Размер клетки в пикселях при рендере/экспорте. */
export const DEFAULT_CELL_SIZE = 64

export function isMapDimension(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_MAP_SIZE
}

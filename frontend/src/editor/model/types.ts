import type { TerrainRegion } from './regions'
import type { WallSegment } from './wallSegments'
import type { Door } from './doors'
import type { StairsPolygon } from './stairs'
import type { MapLight } from './lights'
import type { MapText } from './text'

export { TILE_TYPES, MAX_MAP_DIMENSION } from '@/shared/tiles'
export type { TileTypeName } from '@/shared/tiles'
export type { TerrainRegion } from './regions'
export type { WallExtends, WallSegment } from './wallSegments'
export type { Door } from './doors'
export type { StairsPolygon } from './stairs'
export type { MapLight } from './lights'
export type { MapText, TextAlign, TextFontFamily, TextStyle } from './text'

/** Версия векторной модели карты. Пишем/читаем только её (миграций нет). */
export const MAP_VERSION = 7

/** Произвольный угол поворота объекта в градусах (этап 35; не только 0/90/180/270). */
export type ObjectRotation = number

export interface ObjectScale {
  readonly w: number
  readonly h: number
}

/**
 * Объект карты; footprint определяется scale (по умолчанию 1×1). `w`/`h` —
 * float-размеры > 0 (плавный ресайз, этап 35; минимум задаёт UI).
 * `x`/`y` — float-координата левого-верхнего угла в мировых единицах (клетках):
 * объект НЕ привязан к сетке и может свисать за правый/нижний край.
 * `rotation` — произвольный угол (градусы); косметическое свойство, влияет
 * только на рендер, НЕ на footprint.
 * `imageId` — конкретный вариант отображения (этап 32): всегда слаг из
 * `variants` вида, без состояний «по умолчанию»/«без текстуры».
 */
export interface MapObject {
  readonly id: number
  readonly kindId: string
  readonly x: number
  readonly y: number
  readonly rotation?: ObjectRotation
  readonly scale?: ObjectScale
  readonly imageId: string
}

/** Сетка карты: размеры в клетках и размер клетки в пикселях. */
export interface MapGrid {
  readonly width: number
  readonly height: number
  readonly cellSize: number
}

/**
 * Векторная модель карты (v7). Покрытие — регионы-полигоны, границы — стены
 * (тело), двери — самостоятельные проёмы (отрезок `a`–`b` + `imageId`), лестницы —
 * отдельные сущности-контуры. Объекты — float-прямоугольники (мировые клетки),
 * свет остаётся клеточным (grid), текстовые надписи — float-якоря со стилем.
 */
export interface MapModel {
  readonly version: typeof MAP_VERSION
  readonly grid: MapGrid
  readonly regions: readonly TerrainRegion[]
  readonly walls: readonly WallSegment[]
  readonly doors: readonly Door[]
  readonly stairs: readonly StairsPolygon[]
  readonly objects: readonly MapObject[]
  readonly texts: readonly MapText[]
  readonly lights: readonly MapLight[]
}

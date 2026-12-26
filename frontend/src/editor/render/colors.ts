import type { TileTypeName } from '../model/types'

/** Цвета плиток рендера без спрайтов; палитра UI — в src/index.css. */
export const TILE_COLORS: Record<TileTypeName, string> = {
  // «Пусто» совпадает с фоном холста: стёртая область читается как чистый лист.
  empty: '#ffffff',
  floor: '#8a7f66',
  grass: '#3f6d3a',
  water: '#2f5f8a',
  stone: '#6e6e78',
  sand: '#c9b476',
  wall: '#3c3550',
}

/** Цвет поперечных линий-ступеней внутри лестницы (отдельная сущность). */
export const STAIRS_STEP_COLOR = '#1a1008'
/** Тёмный контур лестницы (этап 27: повышен контраст). */
export const STAIRS_OUTLINE_COLOR = '#3a2a15'
/** Полупрозрачная заливка области лестницы поверх покрытия. */
export const STAIRS_FILL_COLOR = 'rgba(107, 90, 60, 0.15)'

export const GRID_POINT_COLOR = '#4a4a63'
/** Цвет точки сетки на свободном поле (не покрыто): тусклый на светлом холсте. */
export const EMPTY_GRID_POINT_COLOR = '#d0d0d0'
/** Подложка линий сетки (этап 29): белая, шире тёмной — контраст на любом фоне. */
export const GRID_LINE_UNDERLAY_COLOR = 'rgba(255, 255, 255, 0.7)'
/** Толщина белой подложки линий сетки в экранных пикселях. */
export const GRID_LINE_UNDERLAY_WIDTH = 2
/** Тёмная линия сетки поверх подложки (этап 29). */
export const GRID_LINE_COLOR = 'rgba(30, 30, 40, 0.5)'
/** Толщина тёмной линии сетки в экранных пикселях. */
export const GRID_LINE_WIDTH = 1
/** Радиус точки сетки в экранных пикселях (постоянный, не зависит от зума). */
export const GRID_POINT_RADIUS = 1.5
/** Радиус точки сетки в SVG (доля клетки) — для печати. */
export const GRID_POINT_RADIUS_RATIO = 0.04
/** Радиус точки сетки на свободном поле — доля от радиуса покрытой точки. */
export const EMPTY_GRID_POINT_RADIUS_SCALE = 0.6
export const CANVAS_BACKGROUND_COLOR = '#ffffff'
export const FALLBACK_OBJECT_COLOR = '#888888'
export const OBJECT_OUTLINE_COLOR = '#00000066'
export const HIGHLIGHT_COLOR = '#6c47c8'
/** Полупрозрачная заливка выделения (этап 28) — область объекта яснее. */
export const HIGHLIGHT_FILL_COLOR = 'rgba(108, 71, 200, 0.15)'
/** Цвет точек-кандидатов привязки при наведении. */
export const SNAP_CANDIDATE_COLOR = '#7d7da3'
/** Радиус точки-кандидата в экранных пикселях. */
export const SNAP_CANDIDATE_RADIUS = 2
/** Цвет ближайшей к курсору точки-кандидата (контрастная подсветка). */
export const SNAP_NEAREST_COLOR = '#1a1a2e'
/** Радиус ближайшей точки-кандидата в экранных пикселях. */
export const SNAP_NEAREST_RADIUS = 3.5
/** Единственный цвет стены (этап 31): чёрный, без отдельного контура. */
export const WALL_COLOR = '#000000'
export const DOOR_FILL_COLOR = '#b0762f'
export const LIGHT_GLOW_COLOR = 'rgba(255, 214, 130, 0.28)'
export const LIGHT_MARKER_COLOR = '#ffb340'
/** Заливка текстовых надписей: чёрный по умолчанию. */
export const TEXT_FILL_COLOR = '#000000'
/** Пиксельная обводка-контур букв: белая, поверх любого фона. */
export const TEXT_OUTLINE_COLOR = '#ffffff'

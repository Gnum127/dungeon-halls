import type { MapObject, ObjectScale } from './types'

export type ObjectCategory = 'structural' | 'furniture' | 'dungeon'

/**
 * Вариант отображения вида (этап 32): конкретный `imageId` из
 * `sprites/manifest.json.objectTextures` + ключ i18n его названия.
 * Порядок вариантов = порядок в UI; первый — «дефолт» при размещении.
 */
export interface ObjectVariant {
  readonly imageId: string
  readonly labelKey: string
}

/**
 * Реестр видов объектов — данные, а не логика: новый вид добавляется
 * записью сюда (+ ключи i18n), без изменения кода потребителей.
 */
export const OBJECT_KIND_REGISTRY = {
  table: {
    labelKey: 'editor.objects.table',
    color: '#8a5a2b',
    category: 'furniture' as const,
    defaultScale: { w: 2, h: 2 },
    variants: [
      { imageId: 'table-wooden', labelKey: 'editor.objects.variants.tableWooden' },
      { imageId: 'table-round', labelKey: 'editor.objects.variants.tableRound' },
    ],
  },
  chair: {
    labelKey: 'editor.objects.chair',
    color: '#6b4423',
    category: 'furniture' as const,
    variants: [
      { imageId: 'chair-wooden', labelKey: 'editor.objects.variants.chairWooden' },
      { imageId: 'chair-stool', labelKey: 'editor.objects.variants.chairStool' },
    ],
  },
  chest: {
    labelKey: 'editor.objects.chest',
    color: '#9c6b30',
    category: 'furniture' as const,
    variants: [
      { imageId: 'chest-wooden', labelKey: 'editor.objects.variants.chestWooden' },
      { imageId: 'chest-metal', labelKey: 'editor.objects.variants.chestMetal' },
      { imageId: 'chest-mimic', labelKey: 'editor.objects.variants.chestMimic' },
    ],
  },
  barrel: {
    labelKey: 'editor.objects.barrel',
    color: '#7a5a2b',
    category: 'furniture' as const,
    variants: [
      { imageId: 'barrel-wooden', labelKey: 'editor.objects.variants.barrelWooden' },
      { imageId: 'barrel-broken', labelKey: 'editor.objects.variants.barrelBroken' },
    ],
  },
  torch: {
    labelKey: 'editor.objects.torch',
    color: '#e08a2d',
    category: 'dungeon' as const,
    variants: [
      { imageId: 'torch-wall', labelKey: 'editor.objects.variants.torchWall' },
      { imageId: 'torch-stand', labelKey: 'editor.objects.variants.torchStand' },
    ],
  },
  bush: {
    labelKey: 'editor.objects.bush',
    color: '#2d6b2d',
    category: 'dungeon' as const,
    variants: [
      { imageId: 'bush-green', labelKey: 'editor.objects.variants.bushGreen' },
      { imageId: 'bush-barren', labelKey: 'editor.objects.variants.bushBarren' },
    ],
  },
  tree: {
    labelKey: 'editor.objects.tree',
    color: '#2d5a1e',
    category: 'dungeon' as const,
    defaultScale: { w: 2, h: 2 },
    variants: [
      { imageId: 'tree-green', labelKey: 'editor.objects.variants.treeGreen' },
      { imageId: 'tree-barren', labelKey: 'editor.objects.variants.treeBarren' },
    ],
  },
  rock: {
    labelKey: 'editor.objects.rock',
    color: '#6e6e78',
    category: 'dungeon' as const,
    defaultScale: { w: 2, h: 2 },
    variants: [
      { imageId: 'rock-boulder', labelKey: 'editor.objects.variants.rockBoulder' },
      { imageId: 'rock-cave', labelKey: 'editor.objects.variants.rockCave' },
    ],
  },
  ladder: {
    labelKey: 'editor.objects.ladder',
    color: '#8a6e4b',
    category: 'dungeon' as const,
    variants: [{ imageId: 'ladder-wooden', labelKey: 'editor.objects.variants.ladderWooden' }],
  },
} as const

export type ObjectKindId = keyof typeof OBJECT_KIND_REGISTRY

export interface ObjectKindEntry {
  readonly id: ObjectKindId
  readonly labelKey: string
  readonly color: string
  readonly category: ObjectCategory
  /** Стартовый размер при размещении; отсутствует = 1×1. */
  readonly defaultScale?: ObjectScale
  /** Варианты отображения вида; первый — «дефолт» при размещении. */
  readonly variants: readonly ObjectVariant[]
}

/**
 * Порядок видов в UI фиксируется порядком записей реестра.
 */
export const OBJECT_KIND_ENTRIES: readonly ObjectKindEntry[] = (
  Object.keys(OBJECT_KIND_REGISTRY) as ObjectKindId[]
).map((id) => {
  const entry = OBJECT_KIND_REGISTRY[id]
  return {
    id,
    labelKey: entry.labelKey,
    color: entry.color,
    category: entry.category,
    variants: entry.variants,
    ...('defaultScale' in entry && { defaultScale: entry.defaultScale }),
  }
})

export const OBJECT_KINDS: readonly ObjectKindId[] = OBJECT_KIND_ENTRIES.map((entry) => entry.id)

// Выводится из реестра во время выполнения; приведение безопасно,
// т.к. ключи взяты из того же объекта.
export const OBJECT_COLORS = Object.fromEntries(
  OBJECT_KIND_ENTRIES.map((entry) => [entry.id, entry.color]),
) as Record<ObjectKindId, string>

export function isKnownKind(kindId: string): kindId is ObjectKindId {
  return Object.hasOwn(OBJECT_KIND_REGISTRY, kindId)
}

function entryForKind(kindId: ObjectKindId): ObjectKindEntry | undefined {
  return OBJECT_KIND_ENTRIES.find((entry) => entry.id === kindId)
}

/** Варианты отображения вида (пустой массив, если вид неизвестен). */
export function variantsForKind(kindId: string): readonly ObjectVariant[] {
  return isKnownKind(kindId) ? (entryForKind(kindId)?.variants ?? []) : []
}

/** imageId варианта по умолчанию (первого) для вида; undefined — вид без вариантов. */
export function defaultImageIdForKind(kindId: string): string | undefined {
  return variantsForKind(kindId)[0]?.imageId
}

/** Является ли imageId одним из вариантов вида (используется в валидации). */
export function isVariantOfKind(imageId: string, kindId: string): boolean {
  return variantsForKind(kindId).some((variant) => variant.imageId === imageId)
}

/** Является ли imageId вариантом ЛЮБОГО известного вида (для каталога дверей и манифеста). */
export function isKnownObjectImage(imageId: string): boolean {
  return OBJECT_KIND_ENTRIES.some((entry) =>
    entry.variants.some((variant) => variant.imageId === imageId),
  )
}

// ---------------------------------------------------------------------------
// Footprint utilities
// ---------------------------------------------------------------------------

/**
 * Footprint объекта: прямоугольник [x..x+w) × [y..y+h) в мировых единицах
 * (клетках). `x`/`y` — float-координата левого-верхнего угла; `w`/`h` — размер
 * из scale (по умолчанию 1×1). Поворот на footprint НЕ влияет (косметика).
 */
export function objectFootprint(obj: MapObject): { x: number; y: number; w: number; h: number } {
  const w = obj.scale?.w ?? 1
  const h = obj.scale?.h ?? 1
  return { x: obj.x, y: obj.y, w, h }
}

/** Проверка пересечения двух прямоугольников (в клетках). */
export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/**
 * Origin объекта внутри карты: левый-верхний угол неотрицателен. Правый-нижний
 * край может свисать за границу карты (этап 23: свободное float-размещение).
 */
export function footprintInBounds(obj: MapObject): boolean {
  return Number.isFinite(obj.x) && Number.isFinite(obj.y) && obj.x >= 0 && obj.y >= 0
}

/** Прямоугольник footprint'а (float, клетки) свободен от других объектов. */
export function isFootprintFree(
  objects: readonly MapObject[],
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const target = { x, y, w, h }
  return !objects.some((obj) => rectsOverlap(target, objectFootprint(obj)))
}

/** Объект, чей footprint содержит точку (x,y), последний в массиве (z-order). */
export function topmostObjectAt(
  objects: readonly MapObject[],
  x: number,
  y: number,
): MapObject | undefined {
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const obj = objects[i]
    const { x: ox, y: oy, w, h } = objectFootprint(obj)
    if (x >= ox && x < ox + w && y >= oy && y < oy + h) return obj
  }
  return undefined
}

export function nextObjectId(objects: readonly MapObject[]): number {
  return objects.reduce((max, object) => Math.max(max, object.id), 0) + 1
}

export function findObjectById(objects: readonly MapObject[], id: number): MapObject | undefined {
  return objects.find((object) => object.id === id)
}

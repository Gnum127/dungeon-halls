/**
 * Каталог текстур дверей (этап 32): `imageId` — стабильный слаг варианта из
 * `sprites/objects/` (ключ `objectTextures` манифеста), `labelKey` — ключ i18n
 * названия. Дверь хранит только `imageId`; картинку резолвит атлас при рендере.
 */
export interface DoorCatalogEntry {
  readonly imageId: string
  readonly labelKey: string
}

export const DOOR_CATALOG: readonly DoorCatalogEntry[] = [
  { imageId: 'door-wooden', labelKey: 'editor.doors.wooden' },
  { imageId: 'door-iron', labelKey: 'editor.doors.iron' },
  { imageId: 'door-stone', labelKey: 'editor.doors.stone' },
]

/** Текстура двери по умолчанию (первый вариант каталога). */
export const DEFAULT_DOOR_IMAGE_ID = DOOR_CATALOG[0].imageId

export function isKnownDoorImage(imageId: string | null): boolean {
  return imageId !== null && DOOR_CATALOG.some((entry) => entry.imageId === imageId)
}

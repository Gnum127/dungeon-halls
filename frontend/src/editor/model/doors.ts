import { distance, isFinitePoint } from '@/shared/point'
import type { Point } from '@/shared/point'
import { newId } from '@/shared/id'
import { DEFAULT_DOOR_IMAGE_ID, isKnownDoorImage } from './doorCatalog'

/**
 * Дверь — самостоятельная сущность (не привязана к стене): проём задаётся
 * отрезком `a`–`b` (створка всегда закрыта и лежит на нём). `imageId` —
 * конкретный вариант текстуры из каталога дверей (этап 33, без «без текстуры»).
 */
export interface Door {
  readonly id: string
  readonly a: Point
  readonly b: Point
  readonly imageId: string
}

/** Толщина полотна двери в долях клетки (canvas/SVG/PDF + хит-тест). */
export const DOOR_THICKNESS_FRACTION = 0.18

/** Минимальный радиус попадания в экранных пикселях (чтобы не целиться в полотно). */
const DOOR_HIT_MIN_PX = 14
/** Во сколько раз зона попадания шире полутолщины полотна. */
const DOOR_HIT_THICKNESS_SCALE = 5

/**
 * Радиус попадания по двери в мировых клетках для данного масштаба (этап 33):
 * считается из толщины полотна (`DOOR_THICKNESS_FRACTION`) и размера клетки, а
 * не фиксирован 0.15 — целиться в самое полотно не нужно, попадание заметно
 * шире проёма.
 */
export function doorHitRadius(cellSize: number): number {
  if (!(cellSize > 0)) return (DOOR_THICKNESS_FRACTION / 2) * DOOR_HIT_THICKNESS_SCALE
  const halfThicknessPx = Math.max(4, cellSize * DOOR_THICKNESS_FRACTION) / 2
  return Math.max(DOOR_HIT_MIN_PX, halfThicknessPx * DOOR_HIT_THICKNESS_SCALE) / cellSize
}

export function isValidDoor(door: Door): boolean {
  return (
    typeof door.id === 'string' &&
    door.id.length > 0 &&
    isFinitePoint(door.a) &&
    isFinitePoint(door.b) &&
    distance(door.a, door.b) > 0 &&
    typeof door.imageId === 'string' &&
    isKnownDoorImage(door.imageId)
  )
}

export function assertValidDoor(door: Door): void {
  if (typeof door.id !== 'string' || door.id.length === 0) {
    throw new RangeError('Door id must be a non-empty string')
  }
  if (!isFinitePoint(door.a) || !isFinitePoint(door.b)) {
    throw new RangeError('Door endpoints must be finite points')
  }
  if (distance(door.a, door.b) === 0) {
    throw new RangeError('Door endpoints must not coincide')
  }
  if (typeof door.imageId !== 'string' || !isKnownDoorImage(door.imageId)) {
    throw new RangeError(`Door imageId must be a known door image, got ${String(door.imageId)}`)
  }
}

export function createDoor(
  a: Point,
  b: Point,
  options: { imageId?: string; id?: string } = {},
): Door {
  const door: Door = {
    id: options.id ?? newId(),
    a: { x: a.x, y: a.y },
    b: { x: b.x, y: b.y },
    imageId: options.imageId ?? DEFAULT_DOOR_IMAGE_ID,
  }
  assertValidDoor(door)
  return door
}

export function findDoorById(doors: readonly Door[], id: string): Door | undefined {
  return doors.find((door) => door.id === id)
}

/** Длина проёма (створки) в клетках. */
export function doorLength(door: Door): number {
  return distance(door.a, door.b)
}

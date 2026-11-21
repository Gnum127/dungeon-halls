import { useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { Command } from '../model/commands'
import { doorHitRadius } from '../model/doors'
import { doorHitTest } from '../tools/doorHitTest'
import { doorEndpoints } from '../tools/doorPlacement'
import type { MapModel } from '../model/types'
import type { Point } from '@/shared/point'
import type { Viewport } from '../render/viewport'
import { useWorldPointFromEvent } from './useCellFromEvent'

interface DoorToolOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  active: boolean
  model: MapModel
  /** Текстура ставящейся двери (вариант каталога, этап 33). */
  imageId: string
  viewportRef: RefObject<Viewport>
  onCommit: (command: Command | null) => void
}

export interface DoorPreview {
  readonly a: Point
  readonly b: Point
}

const LEFT_BUTTON = 0
const RIGHT_BUTTON = 2

function pointsEqual(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

/**
 * Инструмент дверей в 2 клика: первый клик — начало проёма, второй — конец
 * (оба конца — к характеристическим точкам своих клеток). Дверь не привязана
 * к стене; правый клик по существующей двери удаляет её, левый — ничего не
 * делает. Хит-тест двери — `doorHitTest`.
 */
export function useDoorTool(options: DoorToolOptions): {
  preview: DoorPreview | null
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void
    onPointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void
    onPointerCancel: () => void
  }
} {
  const { canvasRef, active, model, imageId, viewportRef, onCommit } = options
  const worldFromEvent = useWorldPointFromEvent(canvasRef, viewportRef)
  const [pending, setPending] = useState<{ startWorld: Point; a: Point; b: Point } | null>(null)
  // При деактивации инструмента сбрасываем недостроенный проём во время рендера.
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (!active) setPending(null)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active) return
    if (event.button !== LEFT_BUTTON && event.button !== RIGHT_BUTTON) return
    const world: Point = worldFromEvent(event)
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return

    const cellSize = viewportRef.current?.cellSize ?? 0
    const hitDoorId = doorHitTest(world, model.doors, doorHitRadius(cellSize))
    if (hitDoorId) {
      // По двери: правый клик удаляет, левый ничего не делает (угол створки
      // и её текстура правятся в панели параметров — этап 28).
      if (event.button !== RIGHT_BUTTON) return
      event.preventDefault()
      setPending(null)
      onCommit({ kind: 'removeDoor', id: hitDoorId })
      return
    }
    if (event.button !== LEFT_BUTTON) return

    event.preventDefault()
    if (!pending) {
      const { a, b } = doorEndpoints(world, world)
      setPending({ startWorld: world, a, b })
      return
    }
    const { a, b } = doorEndpoints(pending.startWorld, world)
    setPending(null)
    if (pointsEqual(a, b)) return
    onCommit({ kind: 'addDoor', a, b, imageId })
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active || !pending) return
    const world = worldFromEvent(event)
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return
    const { a, b } = doorEndpoints(pending.startWorld, world)
    setPending((previous) => (previous ? { startWorld: previous.startWorld, a, b } : previous))
  }

  function onPointerCancel() {
    setPending(null)
  }

  return {
    preview: pending ? { a: pending.a, b: pending.b } : null,
    handlers: { onPointerDown, onPointerMove, onPointerCancel },
  }
}

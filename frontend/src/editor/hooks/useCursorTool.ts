import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { RefObject } from 'react'
import { isEditableTarget } from '../dom/isEditableTarget'
import type { Command } from '../model/commands'
import { findObjectById } from '../model/objects'
import { doorHitRadius, findDoorById } from '../model/doors'
import { stairsControlPoints } from '../model/stairs'
import type { StairsControlPoints } from '../model/stairs'
import {
  doorHandleAt,
  resizeHandleAt,
  resizedFootprint,
  rotationHandleAt,
  stairsHandleAt,
} from '../model/selection'
import type {
  DoorHandle,
  ObjectBounds,
  ResizeHandle,
  SelectedEntity,
  StairsHandle,
} from '../model/selection'
import { snapToHalfGrid } from '../model/snap'
import type { MapModel } from '../model/types'
import { doorHitTest } from '../tools/doorHitTest'
import { stairsHitTest } from '../tools/stairsHitTest'
import { isValidStairsShape, stairsVerticesRaw } from '../tools/stairsPlacement'
import { topmostObjectAt } from '../tools/objects'
import { topmostTextAt } from '../tools/textHitTest'
import { isTextAnchorInBounds } from '../model/text'
import type { Viewport } from '../render/viewport'
import { useWorldPointFromEvent } from './useCellFromEvent'
import type { Point } from '@/shared/point'

interface CursorToolOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  viewportRef: RefObject<Viewport>
  store: { dispatch: (command: Command) => void }
  model: MapModel
  active: boolean
  selected: SelectedEntity
  onSelect: (entity: SelectedEntity) => void
}

interface MoveState {
  readonly mode: 'move'
  pointerId: number
  objectId: number
  /** Мировая точка (клетки) курсора в начале перетаскивания. */
  pointerStartX: number
  pointerStartY: number
  objectStartX: number
  objectStartY: number
  nextX: number
  nextY: number
}

interface ResizeState {
  readonly mode: 'resize'
  pointerId: number
  objectId: number
  handle: ResizeHandle
  bounds: ObjectBounds
}

interface RotateState {
  readonly mode: 'rotate'
  pointerId: number
  objectId: number
  centerX: number
  centerY: number
  startRotation: number
  angle: number
}

interface DoorDragState {
  readonly mode: 'door'
  pointerId: number
  doorId: string
  handle: DoorHandle
  pointerStartX: number
  pointerStartY: number
  startA: Point
  startB: Point
  nextA: Point
  nextB: Point
}

interface StairsDragState {
  readonly mode: 'stairs'
  pointerId: number
  stairsId: string
  handle: StairsHandle
  /** Управляющие точки на старте — для проверки «точка не сдвинулась». */
  startControl: StairsControlPoints
  control: StairsControlPoints
  nextPolygon: readonly Point[]
}

interface TextMoveState {
  readonly mode: 'text'
  pointerId: number
  textId: string
  pointerStartX: number
  pointerStartY: number
  textStartX: number
  textStartY: number
  nextX: number
  nextY: number
}

type DragState =
  MoveState | ResizeState | RotateState | DoorDragState | StairsDragState | TextMoveState

/** Превью перетаскивания текстовой надписи (float-якорь). */
export interface TextDragPreview {
  readonly id: string
  readonly x: number
  readonly y: number
}

/** Превью перемещения объекта (этап 35.1) — картинка следует за курсором. */
export interface MoveDragPreview {
  readonly x: number
  readonly y: number
}

/** Превью перетаскивания двери (живое, до отпускания кнопки). */
export interface DoorDragPreview {
  readonly id: string
  readonly a: Point
  readonly b: Point
}

/** Превью перетаскивания управляющей точки лестницы (этап 34). */
export interface StairsDragPreview {
  readonly id: string
  readonly polygon: readonly Point[]
}

const LEFT_BUTTON = 0
/** Зазор до правой/нижней границы карты: якорь текста строго внутри [0, width). */
const TEXT_EDGE_EPSILON = 1e-6

/**
 * Инструмент «Курсор» (этап 28): клик выделяет объект/дверь/лестницу (мимо —
 * снимает выделение), перетаскивание перемещает объект в float-координатах
 * (одно перетаскивание = одна команда), Shift снапит к полуклетке; за угловой
 * хендл выделенного объекта — плавный float-ресайз с живым превью
 * (`setObjectBounds`); за хендл над объектом — свободный поворот вокруг центра
 * (`setObjectRotation`, этап 35.3); дверь тянется за концы `a`/`b` или тело
 * (`setDoorPoints`, этап 33); лестница — за три управляющие точки
 * (`setStairsPolygon`, этап 34); Delete/Backspace удаляет выделенное.
 */
export function useCursorTool(options: CursorToolOptions): {
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void
    onPointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void
    onPointerUp: (event: ReactPointerEvent<HTMLCanvasElement>) => void
    onPointerCancel: () => void
  }
  /** Превью ресайза: рамка/картинка рисуются по этим bounds до отпускания. */
  resizePreview: ObjectBounds | null
  /** Превью перемещения объекта: картинка идёт за курсором (этап 35.1). */
  movePreview: MoveDragPreview | null
  /** Превью поворота объекта в градусах (этап 35.3). */
  rotatePreview: number | null
  /** Превью перетаскивания двери: рисуется по этим точкам до отпускания. */
  doorPreview: DoorDragPreview | null
  /** Превью перетаскивания точки лестницы: контур/хендлы по этим вершинам. */
  stairsPreview: StairsDragPreview | null
  /** Превью перетаскивания текста: надпись/рамка/панель идут за курсором. */
  textPreview: TextDragPreview | null
} {
  const { canvasRef, viewportRef, store, model, active, selected, onSelect } = options
  const dragRef = useRef<DragState | null>(null)
  const [resizePreview, setResizePreview] = useState<ObjectBounds | null>(null)
  const [movePreview, setMovePreview] = useState<MoveDragPreview | null>(null)
  const [rotatePreview, setRotatePreview] = useState<number | null>(null)
  const [doorPreview, setDoorPreview] = useState<DoorDragPreview | null>(null)
  const [stairsPreview, setStairsPreview] = useState<StairsDragPreview | null>(null)
  const [textPreview, setTextPreview] = useState<TextDragPreview | null>(null)

  const worldPointFromEvent = useWorldPointFromEvent(canvasRef, viewportRef)

  function capturePointer(event: ReactPointerEvent<HTMLCanvasElement>) {
    try {
      canvasRef.current?.setPointerCapture(event.pointerId)
    } catch {
      // Pointer уже неактивен; жест корректно завершится по up/cancel.
    }
  }

  const selectedObject =
    selected?.type === 'object' ? findObjectById(model.objects, selected.id) : undefined
  const selectedStairs =
    selected?.type === 'stairs' ? model.stairs.find((entry) => entry.id === selected.id) : undefined

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active || event.button !== LEFT_BUTTON || dragRef.current !== null) return
    const world = worldPointFromEvent(event)
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return

    // Чистим возможные превью, оставшиеся от прошлого инструмента.
    if (resizePreview !== null) setResizePreview(null)
    if (movePreview !== null) setMovePreview(null)
    if (rotatePreview !== null) setRotatePreview(null)
    if (doorPreview !== null) setDoorPreview(null)
    if (stairsPreview !== null) setStairsPreview(null)
    if (textPreview !== null) setTextPreview(null)

    const cellSize = viewportRef.current?.cellSize ?? 0

    // Хендлы выделенного объекта (поворот, затем углы ресайза) — приоритетнее
    // перемещения и выбора.
    if (selectedObject && cellSize > 0) {
      if (rotationHandleAt(selectedObject, world, cellSize)) {
        event.preventDefault()
        capturePointer(event)
        const scaleW = selectedObject.scale?.w ?? 1
        const scaleH = selectedObject.scale?.h ?? 1
        const startRotation = selectedObject.rotation ?? 0
        dragRef.current = {
          mode: 'rotate',
          pointerId: event.pointerId,
          objectId: selectedObject.id,
          centerX: selectedObject.x + scaleW / 2,
          centerY: selectedObject.y + scaleH / 2,
          startRotation,
          angle: startRotation,
        }
        setRotatePreview(startRotation)
        return
      }
      const handle = resizeHandleAt(selectedObject, world, cellSize)
      if (handle) {
        event.preventDefault()
        capturePointer(event)
        const bounds: ObjectBounds = {
          x: selectedObject.x,
          y: selectedObject.y,
          scale: { w: selectedObject.scale?.w ?? 1, h: selectedObject.scale?.h ?? 1 },
        }
        dragRef.current = {
          mode: 'resize',
          pointerId: event.pointerId,
          objectId: selectedObject.id,
          handle,
          bounds,
        }
        setResizePreview(bounds)
        return
      }
    }

    // Хендл управляющей точки выделенной лестницы — приоритетнее выбора.
    if (selectedStairs && cellSize > 0) {
      const handle = stairsHandleAt(selectedStairs, world, cellSize)
      const control = handle ? stairsControlPoints(selectedStairs) : null
      if (handle && control) {
        event.preventDefault()
        capturePointer(event)
        dragRef.current = {
          mode: 'stairs',
          pointerId: event.pointerId,
          stairsId: selectedStairs.id,
          handle,
          startControl: control,
          control,
          nextPolygon: selectedStairs.polygon.map((p) => ({ x: p.x, y: p.y })),
        }
        setStairsPreview({ id: selectedStairs.id, polygon: selectedStairs.polygon })
        return
      }
    }

    // Надписи рисуются поверх всех слоёв — и выбираются первыми.
    const targetText = topmostTextAt(model.texts, world)
    if (targetText) {
      event.preventDefault()
      onSelect({ type: 'text', id: targetText.id })
      capturePointer(event)
      dragRef.current = {
        mode: 'text',
        pointerId: event.pointerId,
        textId: targetText.id,
        pointerStartX: world.x,
        pointerStartY: world.y,
        textStartX: targetText.x,
        textStartY: targetText.y,
        nextX: targetText.x,
        nextY: targetText.y,
      }
      return
    }

    const target = topmostObjectAt(model, world.x, world.y)
    if (target) {
      event.preventDefault()
      onSelect({ type: 'object', id: target.id })
      capturePointer(event)
      dragRef.current = {
        mode: 'move',
        pointerId: event.pointerId,
        objectId: target.id,
        pointerStartX: world.x,
        pointerStartY: world.y,
        objectStartX: target.x,
        objectStartY: target.y,
        nextX: target.x,
        nextY: target.y,
      }
      return
    }

    const doorId = doorHitTest(world, model.doors, doorHitRadius(cellSize))
    const door = doorId ? findDoorById(model.doors, doorId) : undefined
    if (door) {
      event.preventDefault()
      onSelect({ type: 'door', id: door.id })
      capturePointer(event)
      dragRef.current = {
        mode: 'door',
        pointerId: event.pointerId,
        doorId: door.id,
        // Рядом с концом — тянем конец, иначе всё полотно.
        handle: doorHandleAt(door, world, cellSize) ?? 'body',
        pointerStartX: world.x,
        pointerStartY: world.y,
        startA: { ...door.a },
        startB: { ...door.b },
        nextA: { ...door.a },
        nextB: { ...door.b },
      }
      setDoorPreview({ id: door.id, a: door.a, b: door.b })
      return
    }

    const stairsId = stairsHitTest(world, model.stairs)
    if (stairsId) {
      event.preventDefault()
      onSelect({ type: 'stairs', id: stairsId })
      return
    }

    onSelect(null)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    // Кнопку отпустили вне окна — завершаем жест применением изменения.
    if ((event.buttons & 1) === 0) {
      finishDrag()
      return
    }
    const world = worldPointFromEvent(event)
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return

    if (drag.mode === 'resize') {
      const object = findObjectById(model.objects, drag.objectId)
      if (!object) return
      drag.bounds = resizedFootprint(object, drag.handle, world)
      setResizePreview(drag.bounds)
      return
    }

    if (drag.mode === 'rotate') {
      const degrees = (Math.atan2(world.y - drag.centerY, world.x - drag.centerX) * 180) / Math.PI
      drag.angle = ((degrees % 360) + 360) % 360
      setRotatePreview(drag.angle)
      return
    }

    if (drag.mode === 'door') {
      const dx = world.x - drag.pointerStartX
      const dy = world.y - drag.pointerStartY
      let a = { ...drag.startA }
      let b = { ...drag.startB }
      if (drag.handle !== 'b') a = { x: a.x + dx, y: a.y + dy }
      if (drag.handle !== 'a') b = { x: b.x + dx, y: b.y + dy }
      if (event.shiftKey) {
        if (drag.handle === 'a') {
          a = snapToHalfGrid(a)
        } else if (drag.handle === 'b') {
          b = snapToHalfGrid(b)
        } else {
          // Тело: снапим якорь `a`, а `b` сдвигаем на ту же дельту — длина проёма
          // не меняется (снапить оба конца независимо нельзя).
          const snapped = snapToHalfGrid(a)
          const shiftX = snapped.x - a.x
          const shiftY = snapped.y - a.y
          a = snapped
          b = { x: b.x + shiftX, y: b.y + shiftY }
        }
      }
      drag.nextA = a
      drag.nextB = b
      setDoorPreview({ id: drag.doorId, a, b })
      return
    }

    if (drag.mode === 'stairs') {
      const snapped = snapToHalfGrid(world)
      const control: StairsControlPoints = {
        start: drag.handle === 'start' ? snapped : drag.control.start,
        base: drag.handle === 'base' ? snapped : drag.control.base,
        end: drag.handle === 'end' ? snapped : drag.control.end,
      }
      const vertices = stairsVerticesRaw(control.start, control.base, control.end)
      // Вырожденную форму не показываем/не коммитим — держим последнее валидное.
      if (isValidStairsShape(vertices)) {
        drag.control = control
        drag.nextPolygon = vertices
        setStairsPreview({ id: drag.stairsId, polygon: vertices })
      }
      return
    }

    if (drag.mode === 'text') {
      let nextX = drag.textStartX + (world.x - drag.pointerStartX)
      let nextY = drag.textStartY + (world.y - drag.pointerStartY)
      if (event.shiftKey) {
        const snapped = snapToHalfGrid({ x: nextX, y: nextY })
        nextX = snapped.x
        nextY = snapped.y
      }
      // Якорь обязан оставаться в поле карты [0, width) × [0, height).
      drag.nextX = Math.min(Math.max(0, nextX), model.grid.width - TEXT_EDGE_EPSILON)
      drag.nextY = Math.min(Math.max(0, nextY), model.grid.height - TEXT_EDGE_EPSILON)
      setTextPreview({ id: drag.textId, x: drag.nextX, y: drag.nextY })
      return
    }

    let nextX = drag.objectStartX + (world.x - drag.pointerStartX)
    let nextY = drag.objectStartY + (world.y - drag.pointerStartY)
    if (event.shiftKey) {
      const snapped = snapToHalfGrid({ x: nextX, y: nextY })
      nextX = snapped.x
      nextY = snapped.y
    }
    drag.nextX = Math.max(0, nextX)
    drag.nextY = Math.max(0, nextY)
    setMovePreview({ x: drag.nextX, y: drag.nextY })
  }

  function onPointerUp(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return
    finishDrag()
  }

  function onPointerCancel() {
    // Жест сорван — изменение не применяется.
    dragRef.current = null
    setResizePreview(null)
    setMovePreview(null)
    setRotatePreview(null)
    setDoorPreview(null)
    setStairsPreview(null)
    setTextPreview(null)
  }

  function finishDrag() {
    const drag = dragRef.current
    dragRef.current = null
    setResizePreview(null)
    setMovePreview(null)
    setRotatePreview(null)
    setDoorPreview(null)
    setStairsPreview(null)
    setTextPreview(null)
    if (!drag) return

    if (drag.mode === 'text') {
      // Надпись могли удалить во время drag — невалидную команду не отправляем.
      if (!model.texts.some((entry) => entry.id === drag.textId)) return
      if (drag.nextX === drag.textStartX && drag.nextY === drag.textStartY) return
      if (!isTextAnchorInBounds(model.grid, drag.nextX, drag.nextY)) return
      store.dispatch({ kind: 'moveText', id: drag.textId, x: drag.nextX, y: drag.nextY })
      return
    }

    if (drag.mode === 'stairs') {
      // Лестницу могли удалить во время drag — невалидную команду не отправляем.
      if (!model.stairs.some((entry) => entry.id === drag.stairsId)) return
      // Точка не сдвинулась (снап вернул её же) — команду не отправляем. Сверяем
      // саму точку: пересборка контура даёт float-эпсилон и ломает сравнение.
      const startPoint = drag.startControl[drag.handle]
      const endPoint = drag.control[drag.handle]
      if (startPoint.x === endPoint.x && startPoint.y === endPoint.y) return
      if (!isValidStairsShape(drag.nextPolygon)) return
      store.dispatch({ kind: 'setStairsPolygon', id: drag.stairsId, polygon: drag.nextPolygon })
      return
    }

    if (drag.mode === 'door') {
      // Дверь могли удалить во время drag — невалидную команду не отправляем.
      if (!findDoorById(model.doors, drag.doorId)) return
      const { nextA, nextB } = drag
      const unchanged =
        nextA.x === drag.startA.x &&
        nextA.y === drag.startA.y &&
        nextB.x === drag.startB.x &&
        nextB.y === drag.startB.y
      // Вырожденный проём (концы совпали) не коммитим — иначе RangeError.
      const coincident = nextA.x === nextB.x && nextA.y === nextB.y
      if (unchanged || coincident) return
      store.dispatch({ kind: 'setDoorPoints', id: drag.doorId, a: nextA, b: nextB })
      return
    }

    // Объект могли удалить во время drag — невалидную команду не отправляем.
    if (!findObjectById(model.objects, drag.objectId)) return

    if (drag.mode === 'resize') {
      store.dispatch({
        kind: 'setObjectBounds',
        id: drag.objectId,
        x: drag.bounds.x,
        y: drag.bounds.y,
        scale: { ...drag.bounds.scale },
      })
      return
    }

    if (drag.mode === 'rotate') {
      if (drag.angle === drag.startRotation) return
      store.dispatch({ kind: 'setObjectRotation', id: drag.objectId, rotation: drag.angle })
      return
    }

    if (drag.nextX === drag.objectStartX && drag.nextY === drag.objectStartY) return
    // Origin должен оставаться в границах карты (как при размещении кликом):
    // свисание края разрешено, полный уход за поле — нет.
    const { width, height } = model.grid
    if (drag.nextX < 0 || drag.nextY < 0 || drag.nextX >= width || drag.nextY >= height) return
    store.dispatch({ kind: 'moveObject', id: drag.objectId, x: drag.nextX, y: drag.nextY })
  }

  useEffect(() => {
    if (!active || selected === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      // Не перехватываем клавиши у полей ввода (единый guard с хоткеями).
      if (isEditableTarget(event.target)) return
      event.preventDefault()
      if (selected.type === 'object') store.dispatch({ kind: 'removeObject', id: selected.id })
      else if (selected.type === 'door') store.dispatch({ kind: 'removeDoor', id: selected.id })
      else if (selected.type === 'stairs') store.dispatch({ kind: 'removeStairs', id: selected.id })
      else if (selected.type === 'text') store.dispatch({ kind: 'removeText', id: selected.id })
      onSelect(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, selected, store, onSelect])

  // Переключили инструмент во время жеста — жест отменяется (без коммита).
  useEffect(() => {
    if (!active) dragRef.current = null
  }, [active])

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    // Превью имеют смысл только для активного «Курсора».
    resizePreview: active ? resizePreview : null,
    movePreview: active ? movePreview : null,
    rotatePreview: active ? rotatePreview : null,
    doorPreview: active ? doorPreview : null,
    stairsPreview: active ? stairsPreview : null,
    textPreview: active ? textPreview : null,
  }
}

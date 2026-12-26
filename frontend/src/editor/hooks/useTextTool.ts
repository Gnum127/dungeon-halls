import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { Command } from '../model/commands'
import { DEFAULT_TEXT_CONTENT_PLACEHOLDER, isTextAnchorInBounds } from '../model/text'
import type { TextStyle } from '../model/text'
import type { MapModel } from '../model/types'
import type { Viewport } from '../render/viewport'
import { newId } from '@/shared/id'
import { useWorldPointFromEvent } from './useCellFromEvent'

interface TextToolOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>
  viewportRef: RefObject<Viewport>
  active: boolean
  model: MapModel
  /** Стиль новой надписи (настройки инструмента «Текст»). */
  style: TextStyle
  onCommit: (command: Command | null) => void
  /** Вызывается после размещения надписи: редактор выделяет её и включает курсор. */
  onPlaced: (id: string) => void
}

const LEFT_BUTTON = 0

/**
 * Инструмент «Текст» (этап 37): левый клик по полю карты ставит новую
 * надпись с плейсхолдером и текущим стилем инструмента; якорь — свободная
 * float-точка клика (в границах карты). Сразу после размещения надпись
 * выделяется (переход в «Курсор» делает EditorPage через `onPlaced`), чтобы
 * всплывающая панель над текстом открылась для правки содержимого.
 */
export function useTextTool(options: TextToolOptions): {
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void
  }
} {
  const { canvasRef, viewportRef, active, model, style, onCommit, onPlaced } = options
  const worldFromEvent = useWorldPointFromEvent(canvasRef, viewportRef)

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active || event.button !== LEFT_BUTTON) return
    const world = worldFromEvent(event)
    if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return
    if (!isTextAnchorInBounds(model.grid, world.x, world.y)) return
    event.preventDefault()
    const id = newId()
    onCommit({
      kind: 'addText',
      id,
      x: world.x,
      y: world.y,
      content: DEFAULT_TEXT_CONTENT_PLACEHOLDER,
      style: { ...style },
    })
    onPlaced(id)
  }

  return { handlers: { onPointerDown } }
}

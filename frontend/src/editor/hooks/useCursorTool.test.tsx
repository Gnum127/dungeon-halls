import { createRef, useEffect, useRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createEmptyMap } from '../model/createEmptyMap'
import type { Command } from '../model/commands'
import type { MapModel } from '../model/types'
import type { Viewport } from '../render/viewport'
import type { SelectedEntity } from '../model/selection'
import { stairsVertices } from '../tools/stairsPlacement'
import { useCursorTool } from './useCursorTool'

const CELL = 32
const COLS = 8
const ROWS = 8

function withObject(x: number, y: number): MapModel {
  return {
    ...createEmptyMap(COLS, ROWS),
    objects: [{ id: 1, kindId: 'torch', x, y, imageId: 'torch-wall' }],
  }
}

function withDoor(): MapModel {
  return {
    ...createEmptyMap(COLS, ROWS),
    doors: [{ id: 'door-1', a: { x: 2, y: 2 }, b: { x: 3, y: 2 }, imageId: 'door-wooden' }],
  }
}

function withStairs(): MapModel {
  return {
    ...createEmptyMap(COLS, ROWS),
    stairs: [
      {
        id: 'stairs-1',
        polygon: [
          { x: 1, y: 1 },
          { x: 3, y: 1 },
          { x: 3, y: 2 },
          { x: 1, y: 2 },
        ],
      },
    ],
  }
}

/** Лестница с НАКЛОННОЙ базой: зеркальная вершина (индекс 2) вне сетки 0.5. */
function withSlantedStairs(): MapModel {
  return {
    ...createEmptyMap(COLS, ROWS),
    stairs: [
      {
        id: 'stairs-1',
        polygon: stairsVertices({ x: 0, y: 0 }, { x: 0.5, y: 1.5 }, { x: 1, y: 0 }),
      },
    ],
  }
}

interface HarnessProps {
  model: MapModel
  selected: SelectedEntity
  active?: boolean
  onSelect: (entity: SelectedEntity) => void
  dispatch: (command: Command) => void
  onPreview?: (preview: unknown) => void
  onTextPreview?: (preview: unknown) => void
}

function Harness({
  model,
  selected,
  active = true,
  onSelect,
  dispatch,
  onPreview,
  onTextPreview,
}: HarnessProps) {
  const canvasRef = createRef<HTMLCanvasElement>()
  const viewportRef = useRef<Viewport>({
    width: COLS * CELL,
    height: ROWS * CELL,
    cellSize: CELL,
    offsetX: 0,
    offsetY: 0,
  })
  const { handlers, resizePreview, movePreview, rotatePreview, stairsPreview, textPreview } =
    useCursorTool({
      canvasRef,
      viewportRef,
      store: { dispatch },
      model,
      active,
      selected,
      onSelect,
    })
  useEffect(() => {
    onPreview?.(resizePreview)
  }, [resizePreview, onPreview])
  useEffect(() => {
    onPreview?.(movePreview)
  }, [movePreview, onPreview])
  useEffect(() => {
    onPreview?.(rotatePreview)
  }, [rotatePreview, onPreview])
  useEffect(() => {
    onPreview?.(stairsPreview)
  }, [stairsPreview, onPreview])
  useEffect(() => {
    onTextPreview?.(textPreview)
  }, [textPreview, onTextPreview])
  return <canvas ref={canvasRef} data-testid="canvas" {...handlers} />
}

function setup(
  model: MapModel,
  selected: SelectedEntity = null,
  active = true,
  onPreview?: (preview: unknown) => void,
  onTextPreview?: (preview: unknown) => void,
) {
  const onSelect = vi.fn<(entity: SelectedEntity) => void>()
  const dispatch = vi.fn<(command: Command) => void>()
  render(
    <Harness
      model={model}
      selected={selected}
      active={active}
      onSelect={onSelect}
      dispatch={dispatch}
      onPreview={onPreview}
      onTextPreview={onTextPreview}
    />,
  )
  const canvas = screen.getByTestId('canvas')
  canvas.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: ROWS * CELL,
      right: COLS * CELL,
      width: COLS * CELL,
      height: ROWS * CELL,
      toJSON: () => ({}),
    }) as DOMRect
  return { canvas, onSelect, dispatch }
}

function cellX(col: number) {
  return col * CELL + CELL / 2
}

describe('useCursorTool', () => {
  it('clears the selection when clicking an empty cell', () => {
    const { canvas, onSelect, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(5), clientY: cellX(5) })

    expect(onSelect).toHaveBeenCalledWith(null)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('selects an object and moves it on drag (one command on release)', () => {
    const { canvas, onSelect, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    expect(onSelect).toHaveBeenCalledWith({ type: 'object', id: 1 })
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(3),
      clientY: cellX(2),
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(3), clientY: cellX(2) })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 3, y: 2 })
  })

  it('selects a door on a plain click without dispatching', () => {
    const { canvas, onSelect, dispatch } = setup(withDoor())

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 2.5 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 2.5 * CELL, clientY: 2 * CELL })

    expect(onSelect).toHaveBeenCalledWith({ type: 'door', id: 'door-1' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('moves the whole door when dragged by its body', () => {
    const { canvas, dispatch } = setup(withDoor())

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 2.5 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3.5 * CELL,
      clientY: 3 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3.5 * CELL, clientY: 3 * CELL })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({
      kind: 'setDoorPoints',
      id: 'door-1',
      a: { x: 3, y: 3 },
      b: { x: 4, y: 3 },
    })
  })

  it('drags a single door endpoint by its handle', () => {
    const { canvas, dispatch } = setup(withDoor(), { type: 'door', id: 'door-1' })

    // Тянем конец `a` (2,2) на +0.5 клетки вправо — второй конец неподвижен.
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 2 * CELL, clientY: 2 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 2.5 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 2.5 * CELL, clientY: 2 * CELL })

    expect(dispatch).toHaveBeenCalledWith({
      kind: 'setDoorPoints',
      id: 'door-1',
      a: { x: 2.5, y: 2 },
      b: { x: 3, y: 2 },
    })
  })

  it('does not commit a door drag that collapses the endpoints', () => {
    const { canvas, dispatch } = setup(withDoor(), { type: 'door', id: 'door-1' })

    // Тянем конец `a` точно на конец `b` — вырожденный проём не коммитим.
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 2 * CELL, clientY: 2 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3 * CELL, clientY: 2 * CELL })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('removes the selected door with Delete', () => {
    const { dispatch } = setup(withDoor(), { type: 'door', id: 'door-1' })

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeDoor', id: 'door-1' })
  })

  it('selects a stairs on a plain click without dispatching', () => {
    const { canvas, onSelect, dispatch } = setup(withStairs())

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 2 * CELL,
      clientY: 1.5 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 2 * CELL, clientY: 1.5 * CELL })

    expect(onSelect).toHaveBeenCalledWith({ type: 'stairs', id: 'stairs-1' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drags the stairs end control point and commits setStairsPolygon', () => {
    const { canvas, dispatch } = setup(withStairs(), { type: 'stairs', id: 'stairs-1' })

    // Тянем дальний угол `end` (3,2) к (4,2); зеркальная вершина пересчитывается.
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 3 * CELL, clientY: 2 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 4 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 4 * CELL, clientY: 2 * CELL })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({
      kind: 'setStairsPolygon',
      id: 'stairs-1',
      polygon: [
        { x: 1, y: 1 },
        { x: 3, y: 1 },
        { x: 4, y: 2 },
        { x: 0, y: 2 },
      ],
    })
  })

  it('drags the stairs base control point, keeping the other endpoints fixed', () => {
    const { canvas, dispatch } = setup(withStairs(), { type: 'stairs', id: 'stairs-1' })

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 3 * CELL, clientY: 1 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3.5 * CELL,
      clientY: 1 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3.5 * CELL, clientY: 1 * CELL })

    expect(dispatch).toHaveBeenCalledWith({
      kind: 'setStairsPolygon',
      id: 'stairs-1',
      polygon: [
        { x: 1, y: 1 },
        { x: 3.5, y: 1 },
        { x: 3, y: 2 },
        { x: 1.5, y: 2 },
      ],
    })
  })

  it('shows a live stairs preview while dragging a control point', () => {
    const previews: unknown[] = []
    const { canvas } = setup(withStairs(), { type: 'stairs', id: 'stairs-1' }, true, (preview) =>
      previews.push(preview),
    )

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 3 * CELL, clientY: 2 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 4 * CELL,
      clientY: 2 * CELL,
    })

    expect(previews.at(-1)).toEqual({
      id: 'stairs-1',
      polygon: [
        { x: 1, y: 1 },
        { x: 3, y: 1 },
        { x: 4, y: 2 },
        { x: 0, y: 2 },
      ],
    })
  })

  it('does not commit a stairs drag that leaves the shape unchanged', () => {
    const { canvas, dispatch } = setup(withStairs(), { type: 'stairs', id: 'stairs-1' })

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 3 * CELL, clientY: 2 * CELL })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3 * CELL, clientY: 2 * CELL })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('removes the selected stairs with Delete', () => {
    const { dispatch } = setup(withStairs(), { type: 'stairs', id: 'stairs-1' })

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeStairs', id: 'stairs-1' })
  })

  it('does not commit a stairs drag when the grabbed point snaps back (off-grid mirror)', () => {
    // Наклонная база: зеркало (индекс 2) вне сетки. Тянем `start` (0,0) в
    // пределах той же полуклетки — снап возвращает (0,0), модель не меняется.
    const { canvas, dispatch } = setup(withSlantedStairs(), { type: 'stairs', id: 'stairs-1' })

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 0.1 * CELL,
      clientY: 0.1 * CELL,
    })
    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: 0.1 * CELL,
      clientY: 0.1 * CELL,
    })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('keeps the non-dragged stairs control points fixed when dragging start', () => {
    const model = withSlantedStairs()
    const original = model.stairs[0].polygon
    const { canvas, dispatch } = setup(model, { type: 'stairs', id: 'stairs-1' })

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(canvas, { pointerId: 1, buttons: 1, clientX: 0, clientY: 1 * CELL })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 0, clientY: 1 * CELL })

    expect(dispatch).toHaveBeenCalledTimes(1)
    const command = dispatch.mock.calls[0][0] as Extract<Command, { kind: 'setStairsPolygon' }>
    expect(command.kind).toBe('setStairsPolygon')
    expect(command.polygon[0]).toEqual({ x: 0, y: 1 })
    // base и end — фиксированные управляющие точки: не пере-снапятся.
    expect(command.polygon[1]).toEqual(original[1])
    expect(command.polygon[2]).toEqual(original[2])
  })

  it('resizes the selected object by dragging a corner handle', () => {
    const model: MapModel = {
      ...createEmptyMap(COLS, ROWS),
      objects: [{ id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' }],
    }
    const { canvas, dispatch } = setup(model, { type: 'object', id: 1 })

    // Угол (2,2) footprint'а 1×1: тянем к (3,4) → origin (1,1), размер 2×3.
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 2 * CELL,
      clientY: 2 * CELL,
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3 * CELL,
      clientY: 4 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3 * CELL, clientY: 4 * CELL })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({
      kind: 'setObjectBounds',
      id: 1,
      x: 1,
      y: 1,
      scale: { w: 2, h: 3 },
    })
  })

  it('moves (not resizes) a selected 1×1 object dragged from its centre', () => {
    const model: MapModel = {
      ...createEmptyMap(COLS, ROWS),
      objects: [{ id: 1, kindId: 'chair', x: 1, y: 1, imageId: 'chair-wooden' }],
    }
    const { canvas, dispatch } = setup(model, { type: 'object', id: 1 })

    // Центр клетки (1.5,1.5) — вне хит-зоны угловых хендлов.
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 1.5 * CELL,
      clientY: 1.5 * CELL,
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3.5 * CELL,
      clientY: 2.5 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3.5 * CELL, clientY: 2.5 * CELL })

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 3, y: 2 })
  })

  it('shows a live resize preview without dispatching until release', () => {
    const previews: unknown[] = []
    const model: MapModel = {
      ...createEmptyMap(COLS, ROWS),
      objects: [{ id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' }],
    }
    const { canvas, dispatch } = setup(model, { type: 'object', id: 1 }, true, (preview) =>
      previews.push(preview),
    )

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 2 * CELL, clientY: 2 * CELL })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 3 * CELL,
      clientY: 4 * CELL,
    })

    expect(previews.at(-1)).toEqual({ x: 1, y: 1, scale: { w: 2, h: 3 } })
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 3 * CELL, clientY: 4 * CELL })

    expect(previews.at(-1)).toBeNull()
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('does not dispatch when the drag returns to the origin cell', () => {
    const { canvas, dispatch } = setup(withObject(2, 2))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(2), clientY: cellX(2) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(4),
      clientY: cellX(4),
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(2),
      clientY: cellX(2),
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(2), clientY: cellX(2) })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('removes the selected object on Delete', () => {
    const { dispatch } = setup(withObject(1, 1), { type: 'object', id: 1 })

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeObject', id: 1 })
  })

  it('removes the selected object on Backspace too', () => {
    const { dispatch } = setup(withObject(1, 1), { type: 'object', id: 1 })

    fireEvent.keyDown(window, { key: 'Backspace' })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeObject', id: 1 })
  })

  it('does not drag the object fully outside the grid', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    // Целевой origin уходит за правый край (world x = 9 при ширине 8).
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: COLS * CELL + CELL,
      clientY: cellX(1),
    })
    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: COLS * CELL + CELL,
      clientY: cellX(1),
    })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('clamps a left drag to a zero origin', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    // Курсор уходит левее поля: origin зажимается до 0.
    fireEvent.pointerMove(canvas, { pointerId: 1, buttons: 1, clientX: -16, clientY: cellX(1) })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: -16, clientY: cellX(1) })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 0, y: 1 })
  })

  it('moves a footprint that overhangs the right edge (origin stays inside)', () => {
    const model: MapModel = {
      ...createEmptyMap(COLS, ROWS),
      objects: [
        { id: 1, kindId: 'torch', x: 1, y: 1, scale: { w: 2, h: 1 }, imageId: 'torch-wall' },
      ],
    }
    const { canvas, dispatch } = setup(model)

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 7.5 * CELL,
      clientY: cellX(1),
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 7.5 * CELL, clientY: cellX(1) })

    // origin = 7 (< ширины 8), правый край 2×1 footprint'а свисает за поле.
    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 7, y: 1 })
  })

  it('allows dropping onto another object (collisions removed, этап 28)', () => {
    const model: MapModel = {
      ...createEmptyMap(COLS, ROWS),
      objects: [
        { id: 1, kindId: 'torch', x: 1, y: 1, imageId: 'torch-wall' },
        { id: 2, kindId: 'torch', x: 3, y: 2, imageId: 'torch-wall' },
      ],
    }
    const { canvas, dispatch } = setup(model)

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(3),
      clientY: cellX(2),
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(3), clientY: cellX(2) })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 3, y: 2 })
  })

  it('applies the move when the button is released outside the window', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(3),
      clientY: cellX(2),
    })
    // Left button released outside the window: buttons bit cleared.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 0,
      clientX: cellX(3),
      clientY: cellX(2),
    })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 3, y: 2 })
  })

  it('ignores pointercancel: the move is not applied', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(3),
      clientY: cellX(2),
    })
    fireEvent(
      canvas,
      Object.assign(new Event('pointercancel', { bubbles: true }), { pointerId: 1 }),
    )
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(3), clientY: cellX(2) })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('is inert when another tool is active', () => {
    const { canvas, onSelect, dispatch } = setup(withObject(1, 1), null, false)

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })

    expect(onSelect).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drags the object by a float delta without snapping', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    // +8px = +0.25 клетки — попадает между линиями сетки.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(1) + 8,
      clientY: cellX(1) + 8,
    })
    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: cellX(1) + 8,
      clientY: cellX(1) + 8,
    })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 1.25, y: 1.25 })
  })

  it('snaps to the half-cell step while Shift is held', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    // +12px = +0.375 клетки → снап к ближайшим 0.5 → 1.5.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      shiftKey: true,
      clientX: cellX(1) + 12,
      clientY: cellX(1) + 12,
    })
    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: cellX(1) + 12,
      clientY: cellX(1) + 12,
    })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 1.5, y: 1.5 })
  })

  it('returns to float coordinates when Shift is released between moves', () => {
    const { canvas, dispatch } = setup(withObject(1, 1))

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      shiftKey: true,
      clientX: cellX(1) + 12,
      clientY: cellX(1),
    })
    // Тот же курсор, но без Shift: снап снимается → 1 + 0.375.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(1) + 12,
      clientY: cellX(1),
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(1) + 12, clientY: cellX(1) })

    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 1.375, y: 1 })
  })

  it('shows a live move preview (object follows the cursor) without dispatching', () => {
    const previews: unknown[] = []
    const { canvas, dispatch } = setup(withObject(1, 1), null, true, (preview) =>
      previews.push(preview),
    )

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: cellX(1), clientY: cellX(1) })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: cellX(3),
      clientY: cellX(2),
    })

    expect(previews.at(-1)).toEqual({ x: 3, y: 2 })
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: cellX(3), clientY: cellX(2) })
    expect(dispatch).toHaveBeenCalledWith({ kind: 'moveObject', id: 1, x: 3, y: 2 })
  })

  it('rotates the selected object freely around its centre via the handle', () => {
    const { canvas, dispatch } = setup(withObject(1, 1), { type: 'object', id: 1 })

    // Хендл поворота: центр верхней грани (1.5,1) минус 20px → (1.5, 0.375).
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 1.5 * CELL,
      clientY: 0.375 * CELL,
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 1.5 * CELL,
      clientY: 3.5 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 1.5 * CELL, clientY: 3.5 * CELL })

    // Курсор снизу от центра → 90°.
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ kind: 'setObjectRotation', id: 1, rotation: 90 })
  })

  it('does not dispatch a rotation that ends at the starting angle', () => {
    const { canvas, dispatch } = setup(withObject(1, 1), { type: 'object', id: 1 })

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 1.5 * CELL,
      clientY: 0.375 * CELL,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 1.5 * CELL, clientY: 0.375 * CELL })

    expect(dispatch).not.toHaveBeenCalled()
  })

  it('shows a live rotation preview while dragging the rotation handle', () => {
    const previews: unknown[] = []
    const { canvas } = setup(withObject(1, 1), { type: 'object', id: 1 }, true, (preview) =>
      previews.push(preview),
    )

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 1.5 * CELL,
      clientY: 0.375 * CELL,
    })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 1.5 * CELL,
      clientY: 3.5 * CELL,
    })

    expect(previews.at(-1)).toBe(90)
  })
})

describe('useCursorTool — текст (этап 37)', () => {
  function withText(overrides: Partial<MapModel['texts'][number]> = {}): MapModel {
    return {
      ...createEmptyMap(COLS, ROWS),
      texts: [
        {
          id: 'text-1',
          x: 2,
          y: 1,
          content: 'Hi',
          style: {
            fontSize: 32,
            fontFamily: 'sans',
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
          },
          ...overrides,
        },
      ],
    }
  }

  // Мировые границы текста: x ∈ [2, 2.6], y ∈ [0.6875, 1.3125].
  const insideX = 2.1 * CELL
  const insideY = 1 * CELL

  it('selects the topmost text before objects under it', () => {
    const model: MapModel = {
      ...withText(),
      objects: [{ id: 1, kindId: 'torch', x: 2, y: 1, imageId: 'torch-wall' }],
    }
    const { canvas, onSelect, dispatch } = setup(model)

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: insideX, clientY: insideY })

    expect(onSelect).toHaveBeenCalledWith({ type: 'text', id: 'text-1' })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: insideX, clientY: insideY })
    // Клик без движения не двигает текст.
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drags text with a float anchor, one moveText command on release and a live preview', () => {
    const previews: unknown[] = []
    const { canvas, dispatch } = setup(
      withText(),
      { type: 'text', id: 'text-1' },
      true,
      undefined,
      (preview) => previews.push(preview),
    )

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: insideX, clientY: insideY })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: insideX + CELL,
      clientY: insideY + 2 * CELL,
    })

    expect(previews.at(-1)).toEqual({ id: 'text-1', x: 3, y: 3 })
    expect(dispatch).not.toHaveBeenCalled()

    fireEvent.pointerUp(canvas, {
      pointerId: 1,
      clientX: insideX + CELL,
      clientY: insideY + 2 * CELL,
    })
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({
      kind: 'moveText',
      id: 'text-1',
      x: 3,
      y: 3,
    })
  })

  it('snaps text drag to half cells with Shift and clamps the anchor inside the map', () => {
    const previews: unknown[] = []
    const { canvas, dispatch } = setup(
      withText(),
      { type: 'text', id: 'text-1' },
      true,
      undefined,
      (preview) => previews.push(preview),
    )

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: insideX, clientY: insideY })
    // +0.3 клетки → 2.3 → снап к 2.5.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      shiftKey: true,
      clientX: insideX + 0.3 * CELL,
      clientY: insideY,
    })
    expect(previews.at(-1)).toEqual({ id: 'text-1', x: 2.5, y: 1 })

    // Уход далеко вправо/вниз упирается в [0, width) × [0, height).
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: 100 * CELL,
      clientY: 100 * CELL,
    })
    expect(previews.at(-1)).toMatchObject({ id: 'text-1' })
    const clamped = previews.at(-1) as { x: number; y: number }
    expect(clamped.x).toBeLessThan(COLS)
    expect(clamped.x).toBeCloseTo(COLS)
    expect(clamped.y).toBeLessThan(ROWS)
    expect(clamped.y).toBeCloseTo(ROWS)

    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100 * CELL, clientY: 100 * CELL })
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch.mock.calls[0][0]).toMatchObject({ kind: 'moveText', id: 'text-1' })
  })

  it('deletes the selected text with Delete or Backspace', () => {
    const { dispatch, onSelect } = setup(withText(), { type: 'text', id: 'text-1' })

    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeText', id: 'text-1' })
    expect(onSelect).toHaveBeenCalledWith(null)

    dispatch.mockClear()
    onSelect.mockClear()
    fireEvent.keyDown(window, { key: 'Delete' })
    expect(dispatch).toHaveBeenCalledWith({ kind: 'removeText', id: 'text-1' })
  })

  it('does not dispatch when a text drag returns to the start position', () => {
    const { canvas, dispatch } = setup(withText(), { type: 'text', id: 'text-1' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: insideX, clientY: insideY })
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: insideX + CELL,
      clientY: insideY,
    })
    // Возврат курсора к старту до отпускания — nextX/nextY снова стартовые.
    fireEvent.pointerMove(canvas, {
      pointerId: 1,
      buttons: 1,
      clientX: insideX,
      clientY: insideY,
    })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: insideX, clientY: insideY })
    // nextX/nextY вернулись к стартовым — no-op без команды.
    expect(dispatch).not.toHaveBeenCalled()
  })
})

import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createEmptyMap } from '../model/createEmptyMap'
import { useTextTool } from './useTextTool'
import type { Command } from '../model/commands'
import type { MapModel } from '../model/types'
import type { TextStyle } from '../model/text'
import type { Viewport } from '../render/viewport'

const CELL = 32
const COLS = 8
const ROWS = 8
const STYLE: TextStyle = {
  fontSize: 24,
  fontFamily: 'sans',
  bold: false,
  italic: false,
  underline: false,
  align: 'left',
}

interface HarnessProps {
  model?: MapModel
  active?: boolean
  style?: TextStyle
  onCommit: (command: Command | null) => void
  onPlaced?: (id: string) => void
}

function Harness({
  model = createEmptyMap(COLS, ROWS),
  active = true,
  style = STYLE,
  onCommit,
  onPlaced,
}: HarnessProps) {
  const canvasRef = createRef<HTMLCanvasElement>()
  const viewportRef = {
    current: {
      width: COLS * CELL,
      height: ROWS * CELL,
      cellSize: CELL,
      offsetX: 0,
      offsetY: 0,
    } as Viewport,
  }
  const { handlers } = useTextTool({
    canvasRef,
    viewportRef,
    active,
    model,
    style,
    onCommit,
    onPlaced: onPlaced ?? vi.fn(),
  })
  return <canvas ref={canvasRef} data-testid="canvas" {...handlers} />
}

function setup(options: Partial<HarnessProps> = {}) {
  const onCommit = vi.fn<(command: Command | null) => void>()
  const onPlaced = vi.fn()
  render(<Harness onCommit={onCommit} onPlaced={onPlaced} {...options} />)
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
  return { canvas, onCommit, onPlaced }
}

describe('useTextTool', () => {
  it('places a new text with the tool style on left click and reports the id', () => {
    const style: TextStyle = { ...STYLE, fontSize: 40, bold: true, align: 'center' }
    const { canvas, onCommit, onPlaced } = setup({ style })

    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 1.5 * CELL,
      clientY: 2.25 * CELL,
    })

    expect(onCommit).toHaveBeenCalledTimes(1)
    const command = onCommit.mock.calls[0][0]
    expect(command).toMatchObject({
      kind: 'addText',
      x: 1.5,
      y: 2.25,
      content: 'Text',
      style: { ...style },
    })
    if (command?.kind !== 'addText') throw new Error('unexpected command')
    // Копия стиля: инструмент не делит ссылку на объект стиля с командой.
    expect(command.style).not.toBe(style)
    expect(command.id).toEqual(expect.any(String))
    expect(onPlaced).toHaveBeenCalledWith(command.id)
  })

  it('ignores non-left buttons', () => {
    const { canvas, onCommit, onPlaced } = setup()

    fireEvent.pointerDown(canvas, { button: 2, pointerId: 1, clientX: CELL, clientY: CELL })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onPlaced).not.toHaveBeenCalled()
  })

  it('ignores clicks while the tool is inactive', () => {
    const { canvas, onCommit, onPlaced } = setup({ active: false })

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: CELL, clientY: CELL })
    expect(onCommit).not.toHaveBeenCalled()
    expect(onPlaced).not.toHaveBeenCalled()
  })

  it('ignores clicks outside the map bounds', () => {
    const { canvas, onCommit, onPlaced } = setup()

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: -1, clientY: CELL })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: COLS * CELL, clientY: CELL })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: CELL, clientY: ROWS * CELL })

    expect(onCommit).not.toHaveBeenCalled()
    expect(onPlaced).not.toHaveBeenCalled()
  })
})

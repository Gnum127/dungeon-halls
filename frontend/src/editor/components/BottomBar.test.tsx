import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BottomBar } from './BottomBar'
import type { EditorTool } from '../tools/editorTool'
import { DEFAULT_TEXT_STYLE } from '../model/text'

function renderBar(activeTool: EditorTool) {
  const handlers = {
    onSelectCursor: vi.fn(),
    onSelectPan: vi.fn(),
    onSelectRect: vi.fn(),
    onSelectPolygon: vi.fn(),
    onSelectStairs: vi.fn(),
    onSelectDoor: vi.fn(),
    onSelectText: vi.fn(),
  }
  render(<BottomBar activeTool={activeTool} {...handlers} />)
  return { bar: screen.getByRole('toolbar', { name: 'Tools' }), handlers }
}

describe('BottomBar', () => {
  it('renders the seven tools and marks the active one', () => {
    const { bar } = renderBar({ type: 'cursor' })

    for (const name of ['Cursor', 'Pan', 'Rectangle', 'Polygon', 'Stairs', 'Door', 'Text']) {
      expect(within(bar).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(within(bar).getByRole('button', { name: 'Cursor' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(bar).getByRole('button', { name: 'Door' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('reports the clicked tool', () => {
    const { bar, handlers } = renderBar({ type: 'cursor' })

    fireEvent.click(within(bar).getByRole('button', { name: 'Cursor' }))
    expect(handlers.onSelectCursor).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Polygon' }))
    expect(handlers.onSelectPolygon).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Pan' }))
    expect(handlers.onSelectPan).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Rectangle' }))
    expect(handlers.onSelectRect).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Stairs' }))
    expect(handlers.onSelectStairs).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Door' }))
    expect(handlers.onSelectDoor).toHaveBeenCalledTimes(1)

    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    expect(handlers.onSelectText).toHaveBeenCalledTimes(1)
  })

  it('reflects the text tool as active', () => {
    const { bar } = renderBar({ type: 'text', style: DEFAULT_TEXT_STYLE })
    expect(within(bar).getByRole('button', { name: 'Text' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('reflects region and door tools as active', () => {
    const { bar } = renderBar({ type: 'region-polygon', tileType: 'floor', vertices: 6 })
    expect(within(bar).getByRole('button', { name: 'Polygon' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

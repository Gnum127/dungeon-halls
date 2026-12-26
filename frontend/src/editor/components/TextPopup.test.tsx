import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TextPopup } from './TextPopup'
import { textBounds } from '../model/text'
import type { MapText } from '../model/text'
import type { Viewport } from '../render/viewport'

const viewport: Viewport = { width: 400, height: 300, cellSize: 32, offsetX: 0, offsetY: 0 }

function makeText(overrides: Partial<MapText> = {}): MapText {
  return {
    id: 't1',
    x: 3,
    y: 3,
    content: 'Hello',
    style: {
      fontSize: 24,
      fontFamily: 'sans',
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
    },
    ...overrides,
  }
}

function renderPopup(text: MapText = makeText(), popupViewport: Viewport = viewport) {
  const onContentChange = vi.fn()
  const onStyleChange = vi.fn()
  const view = render(
    <TextPopup
      text={text}
      viewport={popupViewport}
      onContentChange={onContentChange}
      onStyleChange={onStyleChange}
    />,
  )
  return {
    onContentChange,
    onStyleChange,
    group: screen.getByRole('group', { name: 'Text settings' }),
    rerenderWith: (next: MapText) =>
      view.rerender(
        <TextPopup
          text={next}
          viewport={popupViewport}
          onContentChange={onContentChange}
          onStyleChange={onStyleChange}
        />,
      ),
  }
}

describe('TextPopup', () => {
  it('shows a content textarea and the shared style controls', () => {
    const { group } = renderPopup()
    const textarea = within(group).getByRole('textbox')
    expect(textarea).toHaveValue('Hello')
    expect(textarea).toHaveAttribute('placeholder', 'Enter text…')
    expect(within(group).getByRole('group', { name: 'Text style' })).toBeInTheDocument()
  })

  it('commits content on blur only when it is valid and changed', () => {
    const { group, onContentChange, rerenderWith } = renderPopup()
    const textarea = within(group).getByRole('textbox')

    fireEvent.change(textarea, { target: { value: 'World' } })
    expect(onContentChange).not.toHaveBeenCalled()
    fireEvent.blur(textarea)
    expect(onContentChange).toHaveBeenCalledWith('World')
    expect(onContentChange).toHaveBeenCalledTimes(1)

    // После коммита родитель присылает обновлённый текст — повторный blur
    // с тем же значением не шлёт команду.
    rerenderWith(makeText({ content: 'World' }))
    fireEvent.blur(within(group).getByRole('textbox'))
    expect(onContentChange).toHaveBeenCalledTimes(1)
  })

  it('rejects blank or overlong drafts and restores the current content', () => {
    const { group, onContentChange } = renderPopup()
    const textarea = within(group).getByRole('textbox')

    fireEvent.change(textarea, { target: { value: '   ' } })
    fireEvent.blur(textarea)
    expect(onContentChange).not.toHaveBeenCalled()
    expect(textarea).toHaveValue('Hello')

    fireEvent.change(textarea, { target: { value: 'x'.repeat(201) } })
    fireEvent.blur(textarea)
    expect(onContentChange).not.toHaveBeenCalled()
    expect(textarea).toHaveValue('Hello')
  })

  it('commits on Ctrl+Enter and cancels on Escape without committing', () => {
    const { group, onContentChange } = renderPopup()
    const textarea = within(group).getByRole('textbox')

    fireEvent.change(textarea, { target: { value: 'First' } })
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true })
    expect(onContentChange).toHaveBeenCalledWith('First')

    fireEvent.change(textarea, { target: { value: 'Second' } })
    fireEvent.keyDown(textarea, { key: 'Escape' })
    expect(textarea).toHaveValue('Hello')
    expect(onContentChange).toHaveBeenCalledTimes(1)
  })

  it('forwards style patches from the controls', () => {
    const { group, onStyleChange } = renderPopup()
    fireEvent.click(within(group).getByRole('button', { name: 'Bold' }))
    expect(onStyleChange).toHaveBeenCalledWith({ bold: true })
    fireEvent.click(within(group).getByRole('button', { name: 'Align right' }))
    expect(onStyleChange).toHaveBeenLastCalledWith({ align: 'right' })
  })

  it('opens above the text centered on its bounds', () => {
    const text = makeText({ x: 6, y: 8 })
    const { group } = renderPopup(text)
    const bounds = textBounds(text)
    const centerX = (bounds.x + bounds.width / 2) * viewport.cellSize
    const top = bounds.y * viewport.cellSize
    expect(centerX).toBeGreaterThan(128 + 8)
    expect(centerX).toBeLessThan(400 - 128 - 8)
    expect(group).toHaveStyle({ left: `${centerX}px`, top: `${top - 8}px` })
    expect(group).toHaveStyle({ transform: 'translate(-50%, -100%)' })
  })

  it('clamps the panel at the left and right canvas edges', () => {
    // У левого края centerX = 18px; панель 16rem (полуширина 128) + отступ 8.
    const left = renderPopup(makeText({ x: 0, y: 8 })).group
    expect(left).toHaveStyle({ left: '136px' })
  })

  it('clamps the panel at the right canvas edge', () => {
    // У правого края centerX = 434px → 400 - 128 - 8 = 264.
    const right = renderPopup(makeText({ x: 13, y: 8 })).group
    expect(right).toHaveStyle({ left: '264px' })
  })

  it('opens below the text when there is no room above', () => {
    // y=0.5 при fontSize 48: верх текста уже в пределах 150px от верхнего края.
    const { group } = renderPopup(
      makeText({
        y: 0.5,
        style: {
          fontSize: 48,
          fontFamily: 'sans',
          bold: false,
          italic: false,
          underline: false,
          align: 'left',
        },
      }),
    )
    expect(group).toHaveStyle({ transform: 'translate(-50%, 0)' })
  })

  it('keeps the below-placed panel inside the bottom edge of the canvas', () => {
    // Высота холста 240px: без клампа панель (224px) ушла бы за нижний край.
    const shortViewport: Viewport = { ...viewport, height: 240 }
    const { group } = renderPopup(makeText({ y: 0.5 }), shortViewport)
    expect(group).toHaveStyle({ transform: 'translate(-50%, 0)' })
    expect(group).toHaveStyle({ top: '8px' })
  })
})

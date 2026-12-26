import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { EditorPage } from '../EditorPage'
import { makeFakeCtx } from '../render/testFakeCtx'

const fake = makeFakeCtx()

beforeAll(() => {
  // jsdom не реализует 2D-контекст: отдаём записывающий фейк, чтобы рендер
  // прошёл без «Not implemented» и тест проверял именно поведение редактора.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fake.ctx as unknown as CanvasRenderingContext2D,
  )
  // Ненулевой размер области: иначе CanvasView не рисует (viewport 0×0).
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 600,
    right: 800,
    width: 800,
    height: 600,
    toJSON: () => ({}),
  } as DOMRect)
})

async function renderPage() {
  await act(async () => {
    render(<EditorPage />)
  })
  return { bar: screen.getByRole('toolbar', { name: 'Tools' }) }
}

describe('EditorPage', () => {
  it('starts in cursor mode and shows its hint', async () => {
    const { bar } = await renderPage()

    expect(within(bar).getByRole('button', { name: 'Cursor' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Click — select, drag — move, Delete — remove')).toBeInTheDocument()
  })

  it('eraser toggle switches the fill to erasing (regression: it did nothing)', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Rectangle' }))

    const params = screen.getByRole('group', { name: 'Tool settings' })
    fireEvent.click(within(params).getByRole('button', { name: 'Erase area' }))

    expect(within(params).getByText('clears the area')).toBeInTheDocument()
  })

  it('opens and closes editor sections from the rail', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Rectangle' }))

    expect(screen.getByRole('group', { name: 'Tool settings' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'File & export' }))
    expect(screen.queryByRole('group', { name: 'Tool settings' })).not.toBeInTheDocument()
  })

  it('keeps the chosen door texture across tool switches and drops the angle field', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Door' }))

    const select = screen.getByRole('combobox', { name: 'Door texture' })
    expect(select).toHaveValue('door-wooden')
    // The leaf-angle field is gone for good.
    expect(screen.queryByRole('spinbutton', { name: 'Leaf angle' })).toBeNull()

    fireEvent.change(select, { target: { value: 'door-iron' } })
    expect(select).toHaveValue('door-iron')

    fireEvent.click(within(bar).getByRole('button', { name: 'Stairs' }))
    expect(screen.queryByRole('combobox', { name: 'Door texture' })).toBeNull()

    fireEvent.click(within(bar).getByRole('button', { name: 'Door' }))
    expect(screen.getByRole('combobox', { name: 'Door texture' })).toHaveValue('door-iron')
  })

  it('does not carry an object texture over to another kind', async () => {
    await renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Objects' }))

    fireEvent.click(screen.getByRole('button', { name: /^Table/ }))
    const tableSelect = screen.getByRole('combobox', { name: 'Image' })
    fireEvent.change(tableSelect, { target: { value: 'table-round' } })
    expect(tableSelect).toHaveValue('table-round')

    // Другой вид: вариант стола не переносим — берём дефолтный вариант дерева.
    fireEvent.click(screen.getByRole('button', { name: /^Tree/ }))
    expect(screen.getByRole('combobox', { name: 'Image' })).toHaveValue('tree-green')

    // Возврат к столу — дефолтный вариант стола (выбор не переносится между видами).
    fireEvent.click(screen.getByRole('button', { name: /^Table/ }))
    expect(screen.getByRole('combobox', { name: 'Image' })).toHaveValue('table-wooden')
  })

  it('switches to the stairs tool from the bottom bar', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Stairs' }))

    expect(within(bar).getByRole('button', { name: 'Stairs' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Door-only field disappears with the non-door tool.
    expect(screen.queryByRole('combobox', { name: 'Door texture' })).toBeNull()
  })

  it('drops the removed rail sections and trims the file panel to save/load/png', async () => {
    await renderPage()

    // Removed panels must not be reachable from the rail anymore.
    for (const name of ['Light', 'View', 'Generation', 'Elements']) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }

    // The renamed "Objects" section renders the object palette: the tree kind is
    // available, and the removed search box / "Select" button are gone.
    fireEvent.click(screen.getByRole('button', { name: 'Objects' }))
    expect(screen.getByRole('button', { name: /Tree/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Select/ })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'File & export' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export PNG' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export SVG' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Export PDF' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Print light sources' })).toBeNull()
    // PDF settings (paper/orientation/cell scale) are gone with the panel.
    expect(screen.queryByRole('combobox', { name: 'Paper' })).toBeNull()
  })

  it('places a text label, opens its popup and edits content and style in sync', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    expect(within(bar).getByRole('button', { name: 'Text' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Click the map to place a text label')).toBeInTheDocument()

    const canvas = screen.getByTestId('editor-canvas')
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 64, clientY: 64 })

    // После размещения — «Курсор», новая надпись выделена, открыта панель над ней.
    expect(within(bar).getByRole('button', { name: 'Cursor' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const popup = screen.getByRole('group', { name: 'Text settings' })
    const textarea = within(popup).getByRole('textbox')
    expect(textarea).toHaveValue('Text')

    // Та же надпись доступна и в боковой панели.
    const params = screen.getByRole('group', { name: 'Tool settings' })
    expect(within(params).getByText('Text selected')).toBeInTheDocument()

    fireEvent.change(textarea, { target: { value: 'Banner' } })
    fireEvent.blur(textarea)
    fireEvent.click(within(popup).getByRole('button', { name: 'Bold' }))
    fireEvent.click(within(popup).getByRole('button', { name: 'Align center' }))

    expect(within(popup).getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Боковая панель показывает тот же стиль выделенной надписи.
    expect(within(params).getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(params).getByRole('button', { name: 'Align center' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Рендер получил обновлённые содержимое, жирность и выравнивание.
    const fill = fake.calls.filter((call) => call.op === 'fillText').at(-1)
    expect(fill?.args[0]).toBe('Banner')
    expect(fill?.font).toContain('700')
    expect(fill?.textAlign).toBe('center')
  })

  it('lets the sidebar change a selected label and remembers the style for new labels', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    const canvas = screen.getByTestId('editor-canvas')
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 64, clientY: 64 })

    const params = screen.getByRole('group', { name: 'Tool settings' })
    fireEvent.click(within(params).getByRole('button', { name: 'Italic' }))
    fireEvent.change(within(params).getByRole('spinbutton'), { target: { value: '40' } })
    // Правка выделенной надписи отражается во всплывающей панели.
    const popup = screen.getByRole('group', { name: 'Text settings' })
    expect(within(popup).getByRole('button', { name: 'Italic' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(popup).getByRole('spinbutton')).toHaveValue(40)
    expect(fake.calls.filter((call) => call.op === 'fillText').at(-1)?.font).toContain('italic')

    // Настройка инструмента «Текст» сохраняет стиль прошлой выделенной надписи.
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    expect(within(params).getByRole('button', { name: 'Italic' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(params).getByRole('spinbutton')).toHaveValue(40)
  })

  it('deletes the selected label with Backspace and closes the popup', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    fireEvent.pointerDown(screen.getByTestId('editor-canvas'), {
      button: 0,
      pointerId: 1,
      clientX: 64,
      clientY: 64,
    })
    expect(screen.getByRole('group', { name: 'Text settings' })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Backspace' })

    expect(screen.queryByRole('group', { name: 'Text settings' })).toBeNull()
    expect(screen.getByText('Click — select, drag — move, Delete — remove')).toBeInTheDocument()
  })

  it('remembers the style set in the popup for the next text placement', async () => {
    const { bar } = await renderPage()
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    const canvas = screen.getByTestId('editor-canvas')
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 64, clientY: 64 })
    const popup = screen.getByRole('group', { name: 'Text settings' })
    fireEvent.click(within(popup).getByRole('button', { name: 'Underline' }))
    fireEvent.click(within(popup).getByRole('button', { name: 'Align right' }))
    const size = within(popup).getByRole('spinbutton')
    // Размер набирается посимвольно: промежуточная «4» не откатывает поле.
    fireEvent.change(size, { target: { value: '4' } })
    expect(size).toHaveValue(4)
    fireEvent.change(size, { target: { value: '40' } })
    expect(size).toHaveValue(40)
    expect(within(popup).getByRole('button', { name: 'Underline' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Новый инструмент «Текст» наследует стиль из всплывающей панели.
    fireEvent.click(within(bar).getByRole('button', { name: 'Text' }))
    const params = screen.getByRole('group', { name: 'Tool settings' })
    expect(within(params).getByRole('button', { name: 'Underline' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(params).getByRole('button', { name: 'Align right' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(params).getByRole('spinbutton')).toHaveValue(40)

    // Второе размещение рендерится с этим стилем.
    fake.calls.length = 0
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 96, clientY: 64 })
    const fill = fake.calls.filter((call) => call.op === 'fillText').at(-1)
    // cellSize=32 при базовой клетке 64: 40px стиля → 20px в экранных пикселях.
    expect(fill?.font).toContain('20px')
    expect(fill?.textAlign).toBe('right')
  })
})

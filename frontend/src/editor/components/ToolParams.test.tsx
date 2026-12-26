import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DOOR_CATALOG } from '../model/doorCatalog'
import type { TileTypeName } from '../model/types'
import type { EditorTool } from '../tools/editorTool'
import { ToolParams } from './ToolParams'
import type { ToolParamsProps } from './ToolParams'

function renderParams(overrides: Partial<ToolParamsProps> = {}) {
  const props: ToolParamsProps = {
    tool: { type: 'region-rect', tileType: 'floor' },
    tileType: 'floor' as TileTypeName,
    vertexCount: 6,
    autoWalls: true,
    doorImageId: 'door-wooden',
    onSelectTile: vi.fn(),
    onToggleEraser: vi.fn(),
    onVertexCountChange: vi.fn(),
    onAutoWallsChange: vi.fn(),
    onDoorImageChange: vi.fn(),
    onObjectImageChange: vi.fn(),
    onTextStyleChange: vi.fn(),
    ...overrides,
  }
  render(<ToolParams {...props} />)
  return props
}

describe('ToolParams — фигуры', () => {
  it('shows the terrain palette, eraser toggle and auto-walls for a rectangle', () => {
    const props = renderParams({ tool: { type: 'region-rect', tileType: 'floor' } })

    expect(screen.getByRole('group', { name: 'Terrain types' })).toBeInTheDocument()
    // Rectangles have no vertex count field, and door controls stay hidden.
    expect(screen.queryByRole('spinbutton')).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Door texture' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Erase area' }))
    expect(props.onToggleEraser).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('checkbox', { name: 'Auto walls' }))
    expect(props.onAutoWallsChange).toHaveBeenCalledWith(false)
  })

  it('marks the eraser toggle when the tool erases', () => {
    renderParams({ tool: { type: 'region-rect', tileType: 'empty' }, tileType: 'empty' })

    expect(screen.getByRole('button', { name: 'Erase area' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('clears the area')).toBeInTheDocument()
  })

  it('accepts only integer vertex counts in 3..12 for the polygon', () => {
    const props = renderParams({
      tool: { type: 'region-polygon', tileType: 'floor', vertices: 6 },
    })
    const vertices = screen.getByRole('spinbutton', { name: 'Vertices' })

    fireEvent.change(vertices, { target: { value: '8' } })
    expect(props.onVertexCountChange).toHaveBeenCalledWith(8)

    for (const invalid of ['2', '13', '3.5']) {
      fireEvent.change(vertices, { target: { value: invalid } })
    }
    expect(props.onVertexCountChange).toHaveBeenCalledTimes(1)
  })
})

describe('ToolParams — дверь', () => {
  const doorTool: EditorTool = { type: 'door', imageId: 'door-wooden' }

  it('offers the three door variants with no "no texture" option', () => {
    const props = renderParams({ tool: doorTool })

    const select = screen.getByRole('combobox', { name: 'Door texture' })
    expect(select).toHaveValue('door-wooden')
    expect(screen.getAllByRole('option')).toHaveLength(3)
    expect(screen.getByRole('option', { name: 'Wooden' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Iron' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Stone' })).toBeInTheDocument()
    // «Без текстуры» больше нет (этап 33).
    expect(screen.queryByRole('option', { name: /No texture/ })).toBeNull()

    const imageId = DOOR_CATALOG[2].imageId
    fireEvent.change(select, { target: { value: imageId } })
    expect(props.onDoorImageChange).toHaveBeenCalledWith(imageId)
  })

  it('binds the texture dropdown to the persisted door image', () => {
    const imageId = DOOR_CATALOG[1].imageId
    renderParams({ tool: doorTool, doorImageId: imageId })

    expect(screen.getByRole('combobox', { name: 'Door texture' })).toHaveValue(imageId)
  })

  it('shows no leaf-angle field anymore', () => {
    renderParams({ tool: doorTool })
    expect(screen.queryByRole('spinbutton')).toBeNull()
  })
})

describe('ToolParams — выделение (этап 32)', () => {
  it('shows the variant select and rotation controls for the selected object', () => {
    const props = renderParams({
      tool: { type: 'cursor' },
      selectedObject: { id: 5, kindId: 'table', x: 1, y: 1, imageId: 'table-wooden' },
    })

    expect(screen.getByText('Object selected')).toBeInTheDocument()
    const texture = screen.getByRole('combobox', { name: 'Texture' })
    expect(texture).toHaveValue('table-wooden')
    fireEvent.change(texture, { target: { value: 'table-round' } })
    expect(props.onObjectImageChange).toHaveBeenCalledWith('table-round')

    // Нет опций «По умолчанию»/«Без текстуры» и нет поля размера.
    expect(screen.queryByRole('option', { name: 'Default' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'No texture' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Size' })).toBeNull()
    // Поля поворота больше нет (поворот — хендлом, этап 35.3).
    expect(screen.queryByRole('combobox', { name: 'Rotation' })).toBeNull()
  })

  it('shows a single-variant object as a label without a select', () => {
    renderParams({
      tool: { type: 'cursor' },
      selectedObject: { id: 6, kindId: 'ladder', x: 1, y: 1, imageId: 'ladder-wooden' },
    })

    expect(screen.queryByRole('combobox', { name: 'Texture' })).toBeNull()
    expect(screen.getByText('Vertical')).toBeInTheDocument()
  })

  it('shows only the door texture picker for the selected door', () => {
    const props = renderParams({
      tool: { type: 'cursor' },
      selectedDoor: { id: 'd1', a: { x: 1, y: 1 }, b: { x: 2, y: 1 }, imageId: 'door-wooden' },
    })

    expect(screen.getByText('Door selected')).toBeInTheDocument()
    const select = screen.getByRole('combobox', { name: 'Door texture' })
    fireEvent.change(select, { target: { value: 'door-stone' } })
    expect(props.onDoorImageChange).toHaveBeenCalledWith('door-stone')
    expect(screen.queryByRole('combobox', { name: 'Size' })).toBeNull()
  })
})

describe('ToolParams — подсказки', () => {
  it('shows the cursor hint for the cursor tool', () => {
    renderParams({ tool: { type: 'cursor' } })
    expect(screen.getByText('Click — select, drag — move, Delete — remove')).toBeInTheDocument()
  })

  it('shows the pan hint for the pan tool', () => {
    renderParams({ tool: { type: 'pan' } })
    expect(screen.getByText('Hold and drag to pan the map')).toBeInTheDocument()
  })

  it('shows the stairs hint for the stairs tool', () => {
    renderParams({ tool: { type: 'stairs' } })
    expect(screen.getByText('Three clicks: start → base → far edge')).toBeInTheDocument()
  })
})

describe('ToolParams — текст (этап 37)', () => {
  const style = {
    fontSize: 24,
    fontFamily: 'sans' as const,
    bold: false,
    italic: false,
    underline: false,
    align: 'left' as const,
  }

  it('shows the hint and style controls for the text tool and emits patches', () => {
    const props = renderParams({ tool: { type: 'text', style } })

    expect(screen.getByText('Click the map to place a text label')).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Text style' })

    const size = within(group).getByRole('spinbutton')
    expect(size).toHaveValue(24)
    fireEvent.change(size, { target: { value: '32' } })
    expect(props.onTextStyleChange).toHaveBeenCalledWith({ fontSize: 32 })

    // Out-of-range or non-integer size is ignored.
    fireEvent.change(size, { target: { value: '7' } })
    fireEvent.change(size, { target: { value: '33.5' } })
    expect(props.onTextStyleChange).toHaveBeenCalledTimes(1)

    fireEvent.change(within(group).getByRole('combobox'), { target: { value: 'serif' } })
    expect(props.onTextStyleChange).toHaveBeenLastCalledWith({ fontFamily: 'serif' })

    fireEvent.click(within(group).getByRole('button', { name: 'Align center' }))
    expect(props.onTextStyleChange).toHaveBeenLastCalledWith({ align: 'center' })
    expect(within(group).getByRole('button', { name: 'Align left' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(within(group).getByRole('button', { name: 'Bold' }))
    expect(props.onTextStyleChange).toHaveBeenLastCalledWith({ bold: true })
    fireEvent.click(within(group).getByRole('button', { name: 'Italic' }))
    expect(props.onTextStyleChange).toHaveBeenLastCalledWith({ italic: true })
    fireEvent.click(within(group).getByRole('button', { name: 'Underline' }))
    expect(props.onTextStyleChange).toHaveBeenLastCalledWith({ underline: true })
  })

  it('shows the style controls of the selected text in cursor mode', () => {
    const props = renderParams({
      tool: { type: 'cursor' },
      selectedText: {
        id: 't1',
        x: 1,
        y: 1,
        content: 'Label',
        style: { ...style, fontSize: 48, fontFamily: 'mono', bold: true, align: 'right' },
      },
    })

    expect(screen.getByText('Text selected')).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Text style' })
    expect(within(group).getByRole('spinbutton')).toHaveValue(48)
    expect(within(group).getByRole('combobox')).toHaveValue('mono')
    expect(within(group).getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(group).getByRole('button', { name: 'Align right' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(within(group).getByRole('button', { name: 'Bold' }))
    expect(props.onTextStyleChange).toHaveBeenCalledWith({ bold: false })
  })

  it('accepts a font size typed character by character and restores an invalid draft on blur', () => {
    const props = renderParams({ tool: { type: 'text', style } })
    const group = screen.getByRole('group', { name: 'Text style' })
    const size = within(group).getByRole('spinbutton')

    // Промежуточная «4» перед «40» не откатывает поле и не шлёт патч.
    fireEvent.change(size, { target: { value: '4' } })
    expect(size).toHaveValue(4)
    expect(props.onTextStyleChange).not.toHaveBeenCalled()

    fireEvent.change(size, { target: { value: '40' } })
    expect(props.onTextStyleChange).toHaveBeenCalledWith({ fontSize: 40 })
    expect(size).toHaveValue(40)

    // Невалидный черновик (пусто/вне диапазона) сбрасывается к стилю на blur.
    fireEvent.change(size, { target: { value: '' } })
    fireEvent.blur(size)
    expect(size).toHaveValue(24)
    fireEvent.change(size, { target: { value: '200' } })
    fireEvent.blur(size)
    expect(size).toHaveValue(24)
  })
})

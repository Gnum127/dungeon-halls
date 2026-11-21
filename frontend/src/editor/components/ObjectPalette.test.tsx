import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ObjectPalette } from './ObjectPalette'

type ObjectPaletteProps = Parameters<typeof ObjectPalette>[0]

function renderPalette(overrides: Partial<ObjectPaletteProps> = {}) {
  const props: ObjectPaletteProps = {
    activeKindId: 'table',
    onSelectKind: vi.fn(),
    imageId: 'table-wooden',
    onSelectImage: vi.fn(),
    ...overrides,
  }
  render(<ObjectPalette {...props} />)
  return props
}

describe('ObjectPalette — варианты отображения (этап 32)', () => {
  it('lists variants in a select for a multi-variant kind', () => {
    const props = renderPalette({ activeKindId: 'table', imageId: 'table-wooden' })
    const select = screen.getByRole('combobox', { name: 'Image' })
    expect(select).toHaveValue('table-wooden')
    expect(screen.getByRole('option', { name: 'Round table' })).toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'table-round' } })
    expect(props.onSelectImage).toHaveBeenCalledWith('table-round')
  })

  it('shows the variant name as text (no select) for a single-variant kind', () => {
    renderPalette({ activeKindId: 'ladder', imageId: 'ladder-wooden' })
    expect(screen.queryByRole('combobox', { name: 'Image' })).toBeNull()
    expect(screen.getByText('Vertical')).toBeInTheDocument()
  })

  it('does not offer a default or "no texture" option anymore', () => {
    renderPalette({ activeKindId: 'table' })
    expect(screen.queryByRole('option', { name: 'Default' })).toBeNull()
    expect(screen.queryByRole('option', { name: 'No texture' })).toBeNull()
  })

  it('reports kind selection and renders no size/rotation controls', () => {
    const props = renderPalette({ activeKindId: 'table' })
    fireEvent.click(screen.getByRole('button', { name: 'Chair' }))
    expect(props.onSelectKind).toHaveBeenCalledWith('chair')
    // Размер (▦) и указание угла убраны из палитры (этап 32).
    expect(screen.queryByTitle('Size')).toBeNull()
    expect(screen.queryByText('0°')).toBeNull()
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TerrainPalette } from './TerrainPalette'

describe('TerrainPalette', () => {
  it('renders only coverage tiles (no wall or eraser)', () => {
    render(<TerrainPalette selected={null} onSelect={vi.fn()} />)

    expect(screen.getByRole('group', { name: 'Terrain types' })).toBeInTheDocument()
    for (const name of ['Wooden Floor', 'Grass', 'Water', 'Stone', 'Sand']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    // «Стена» и «Ластик» убраны из палитры ландшафта (этап 31).
    expect(screen.queryByRole('button', { name: 'Wall' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eraser' })).toBeNull()
    // Stairs is a separate entity now, not a coverage tile.
    expect(screen.queryByRole('button', { name: 'Stairs' })).toBeNull()
    expect(screen.queryByRole('button', { name: /hex/i })).toBeNull()
  })

  it('marks the selected swatch and reports clicks', () => {
    const onSelect = vi.fn()
    render(<TerrainPalette selected="water" onSelect={onSelect} />)

    expect(screen.getByRole('button', { name: 'Water' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Grass' }))
    expect(onSelect).toHaveBeenCalledWith('grass')
  })
})

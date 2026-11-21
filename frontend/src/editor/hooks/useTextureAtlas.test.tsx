import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSpriteCache } from '../render/sprites/loader'
import { useTextureAtlas } from './useTextureAtlas'

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_value: string) {
    queueMicrotask(() => this.onload?.())
  }
}

function jsonResponse(payload: unknown, ok = true) {
  return { ok, json: async () => payload } as unknown as Response
}

function Harness() {
  const atlas = useTextureAtlas()
  return (
    <div
      data-testid="atlas"
      data-null={String(atlas === null)}
      data-floor={atlas?.tileTextures.floor ? String(atlas.tileTextures.floor.size) : ''}
      data-object={atlas?.objectTextures['table-wooden'] ? 'yes' : ''}
    />
  )
}

beforeEach(() => {
  resetSpriteCache()
  vi.stubGlobal('Image', FakeImage as unknown as typeof Image)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useTextureAtlas', () => {
  it('loads the texture atlas (tiles and object variants)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          version: 2,
          tileTextures: { floor: { path: 'sprites/tiles/floor_wood.png', size: 256 } },
          objectTextures: { 'table-wooden': { path: 'sprites/objects/table_wooden.png' } },
        }),
      ),
    )

    render(<Harness />)

    await waitFor(() => expect(screen.getByTestId('atlas')).toHaveAttribute('data-floor', '256'))
    expect(screen.getByTestId('atlas')).toHaveAttribute('data-object', 'yes')
    expect(screen.getByTestId('atlas')).toHaveAttribute('data-null', 'false')
  })

  it('stays null when the texture manifest is unreachable', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(null, false))
    vi.stubGlobal('fetch', fetchMock)

    render(<Harness />)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByTestId('atlas')).toHaveAttribute('data-null', 'true')
  })
})

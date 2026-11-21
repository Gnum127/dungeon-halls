import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MapFileActions } from './MapFileActions'
import type { FileActionStatus } from './MapFileActions'
import { createEmptyMap } from '../model/createEmptyMap'

function renderActions(exportPng: () => Promise<Blob>) {
  const onResult = vi.fn<(status: FileActionStatus) => void>()
  render(
    <MapFileActions
      getModel={() => createEmptyMap(4, 4)}
      onLoaded={vi.fn()}
      onResult={onResult}
      download={vi.fn()}
      exportPng={exportPng}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }))
  return onResult
}

describe('MapFileActions — PNG export status', () => {
  it('reports success when the export resolves', async () => {
    const onResult = renderActions(() => Promise.resolve(new Blob(['png'])))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith('exported'))
  })

  it('reports exportTooLarge when the export rejects with a RangeError', async () => {
    const onResult = renderActions(() => Promise.reject(new RangeError('too large')))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith('exportTooLarge'))
  })

  it('reports exportFailed for a generic export error', async () => {
    const onResult = renderActions(() => Promise.reject(new Error('boom')))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith('exportFailed'))
  })
})

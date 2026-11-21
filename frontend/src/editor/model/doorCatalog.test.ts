import { describe, expect, it } from 'vitest'
import textureManifest from '../../../public/sprites/manifest.json'
import { DEFAULT_DOOR_IMAGE_ID, DOOR_CATALOG, isKnownDoorImage } from './doorCatalog'

describe('DOOR_CATALOG', () => {
  it('offers at least three door kinds with unique images', () => {
    expect(DOOR_CATALOG.length).toBeGreaterThanOrEqual(3)
    const imageIds = DOOR_CATALOG.map((entry) => entry.imageId)
    expect(new Set(imageIds).size).toBe(imageIds.length)
  })

  it('has unique, non-empty label keys', () => {
    const labels = DOOR_CATALOG.map((entry) => entry.labelKey)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.every((label) => label.length > 0)).toBe(true)
  })

  it('references images that exist in the texture manifest', () => {
    const objectKeys = new Set(Object.keys(textureManifest.objectTextures))
    for (const entry of DOOR_CATALOG) {
      expect(objectKeys.has(entry.imageId)).toBe(true)
    }
  })

  it('exposes the first catalog image as the default', () => {
    expect(DEFAULT_DOOR_IMAGE_ID).toBe(DOOR_CATALOG[0].imageId)
  })
})

describe('isKnownDoorImage', () => {
  it('accepts catalog images and rejects unknown ids and null', () => {
    expect(isKnownDoorImage('door-iron')).toBe(true)
    expect(isKnownDoorImage('nope')).toBe(false)
    expect(isKnownDoorImage(null)).toBe(false)
  })
})

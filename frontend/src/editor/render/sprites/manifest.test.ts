import { describe, expect, it } from 'vitest'
import { TILE_TYPES } from '@/shared/tiles'
import { OBJECT_KINDS, defaultImageIdForKind } from '../../model/objects'
import textureManifest from '../../../../public/sprites/manifest.json'
import {
  TEXTURE_MANIFEST_PATH,
  TEXTURE_MANIFEST_VERSION,
  validateTextureManifest,
} from './manifest'

const VALID = {
  version: 2,
  tileTextures: {
    floor: { path: 'sprites/tiles/floor_wood.png', size: 256 },
    grass: { path: 'sprites/tiles/grass.png', size: 512 },
  },
  objectTextures: { 'table-wooden': { path: 'sprites/objects/table_wooden.png' } },
}

describe('validateTextureManifest', () => {
  it('accepts a valid manifest and an empty one', () => {
    expect(validateTextureManifest(VALID)).toEqual({
      version: 2,
      tileTextures: {
        floor: { path: 'sprites/tiles/floor_wood.png', size: 256 },
        grass: { path: 'sprites/tiles/grass.png', size: 512 },
      },
      objectTextures: { 'table-wooden': { path: 'sprites/objects/table_wooden.png' } },
    })
    expect(validateTextureManifest({ version: 2, tileTextures: {}, objectTextures: {} })).toEqual({
      version: 2,
      tileTextures: {},
      objectTextures: {},
    })
  })

  it('rejects non-objects, null and arrays', () => {
    expect(validateTextureManifest(null)).toBeNull()
    expect(validateTextureManifest(undefined)).toBeNull()
    expect(validateTextureManifest('manifest')).toBeNull()
    expect(validateTextureManifest(42)).toBeNull()
    expect(validateTextureManifest([])).toBeNull()
  })

  it('rejects unsupported versions', () => {
    expect(validateTextureManifest({ ...VALID, version: 1 })).toBeNull()
    expect(validateTextureManifest({ ...VALID, version: 3 })).toBeNull()
    expect(validateTextureManifest({ ...VALID, version: '2' })).toBeNull()
    expect(validateTextureManifest({ tileTextures: {}, objectTextures: {} })).toBeNull()
  })

  it('rejects unknown tile keys but accepts arbitrary object imageId keys', () => {
    expect(
      validateTextureManifest({ ...VALID, tileTextures: { lava: { path: 'x.png', size: 256 } } }),
    ).toBeNull()
    // Ключ objectTextures — произвольный стабильный слаг варианта (этап 32).
    expect(
      validateTextureManifest({
        ...VALID,
        objectTextures: { 'very-unique-workbench-v1': { path: 'a.png' } },
      }),
    ).toEqual({
      version: 2,
      tileTextures: VALID.tileTextures,
      objectTextures: { 'very-unique-workbench-v1': { path: 'a.png' } },
    })
    // Пустой ключ недопустим.
    expect(
      validateTextureManifest({ ...VALID, objectTextures: { '': { path: 'a.png' } } }),
    ).toBeNull()
  })

  it('rejects missing sections, bad paths and bad sizes', () => {
    expect(validateTextureManifest({ version: 2, objectTextures: {} })).toBeNull()
    expect(validateTextureManifest({ version: 2, tileTextures: {} })).toBeNull()
    expect(
      validateTextureManifest({ ...VALID, tileTextures: { floor: { path: '', size: 256 } } }),
    ).toBeNull()
    expect(
      validateTextureManifest({ ...VALID, tileTextures: { floor: { path: 'x.png' } } }),
    ).toBeNull()
    expect(
      validateTextureManifest({ ...VALID, tileTextures: { floor: { path: 'x.png', size: 0 } } }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: Number.POSITIVE_INFINITY } },
      }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: Number.NaN } },
      }),
    ).toBeNull()
    expect(validateTextureManifest({ ...VALID, objectTextures: { 'table-wooden': {} } })).toBeNull()
    expect(validateTextureManifest({ ...VALID, objectTextures: { 'table-wooden': 42 } })).toBeNull()
    expect(validateTextureManifest({ ...VALID, tileTextures: { floor: 42 } })).toBeNull()
  })

  it('exposes the manifest path and schema version constants', () => {
    expect(TEXTURE_MANIFEST_PATH).toBe('sprites/manifest.json')
    expect(TEXTURE_MANIFEST_VERSION).toBe(2)
  })

  it('accepts an optional tile pool and rejects malformed pools', () => {
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: ['a.png', 'b.png'] } },
      }),
    ).toEqual({
      version: 2,
      tileTextures: { floor: { path: 'x.png', size: 256, pool: ['a.png', 'b.png'] } },
      objectTextures: { 'table-wooden': { path: 'sprites/objects/table_wooden.png' } },
    })
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: [] } },
      }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: [''] } },
      }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: [42] } },
      }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: 'x.png' } },
      }),
    ).toBeNull()
    expect(
      validateTextureManifest({
        ...VALID,
        tileTextures: { floor: { path: 'x.png', size: 256, pool: null } },
      }),
    ).toBeNull()
  })
})

describe('shipped texture manifest', () => {
  it('validates and covers known tiles and all object variant imageIds', () => {
    const parsed = validateTextureManifest(textureManifest)
    expect(parsed).not.toBeNull()

    const tileKeys = Object.keys(parsed?.tileTextures ?? {})
    expect(tileKeys).toContain('floor')
    expect(tileKeys.every((key) => (TILE_TYPES as readonly string[]).includes(key))).toBe(true)
    expect(parsed?.tileTextures.floor).toEqual({ path: 'sprites/tiles/floor_wood.png', size: 512 })

    const objectKeys = Object.keys(parsed?.objectTextures ?? {})
    expect(objectKeys.length).toBeGreaterThan(0)
    // Ключи — слаги imageId вариантов (этап 32), а не kindId.
    expect(objectKeys).toContain('table-wooden')
    expect(objectKeys).toContain('door-wooden')
    expect(objectKeys).not.toContain('table')
    // У каждого вида есть хотя бы свой дефолтный вариант текстуры.
    for (const kind of OBJECT_KINDS) {
      expect(objectKeys).toContain(defaultImageIdForKind(kind))
    }
  })
})

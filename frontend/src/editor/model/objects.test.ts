import { describe, expect, it } from 'vitest'
import en from '../../app/i18n/locales/en.json'
import ru from '../../app/i18n/locales/ru.json'
import textureManifest from '../../../public/sprites/manifest.json'
import {
  OBJECT_COLORS,
  OBJECT_KIND_ENTRIES,
  OBJECT_KIND_REGISTRY,
  OBJECT_KINDS,
  defaultImageIdForKind,
  footprintInBounds,
  isFootprintFree,
  isKnownKind,
  isVariantOfKind,
  objectFootprint,
  rectsOverlap,
  topmostObjectAt,
  variantsForKind,
} from './objects'
import { DOOR_CATALOG } from './doorCatalog'
import type { MapObject } from './types'

function resolveKey(resource: object, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      resource,
    )
}

function obj(id: number, x: number, y: number, w = 1, h = 1): MapObject {
  return w === 1 && h === 1
    ? { id, kindId: 'table', x, y, imageId: 'table-wooden' }
    : { id, kindId: 'table', x, y, imageId: 'table-wooden', scale: { w, h } }
}

describe('OBJECT_KIND_REGISTRY', () => {
  it('derives kinds, colors and entries from a single source', () => {
    expect(OBJECT_KINDS).toEqual([
      'table',
      'chair',
      'chest',
      'barrel',
      'torch',
      'bush',
      'tree',
      'rock',
      'ladder',
    ])
    expect(OBJECT_KIND_ENTRIES.map((entry) => entry.id)).toEqual(OBJECT_KINDS)
    expect(Object.keys(OBJECT_COLORS)).toEqual(OBJECT_KINDS)
    for (const entry of OBJECT_KIND_ENTRIES) {
      expect(entry.color).toBe(OBJECT_COLORS[entry.id])
      expect(entry.labelKey).toBe(`editor.objects.${entry.id}`)
      expect(entry.category).toBeDefined()
    }
  })

  it('has a label key for every kind in both locales', () => {
    for (const entry of OBJECT_KIND_ENTRIES) {
      expect(resolveKey(ru, entry.labelKey)).toBeDefined()
      expect(resolveKey(en, entry.labelKey)).toBeDefined()
    }
  })

  it('keeps every registry record consistent with its derived id', () => {
    for (const [id, meta] of Object.entries(OBJECT_KIND_REGISTRY)) {
      expect(meta.labelKey).toContain(id)
      expect(meta.color).toMatch(/^#[0-9a-f]{6}$/i)
      expect(meta.category).toBeDefined()
    }
  })

  it('gives table/tree/rock a 2×2 start size, others default to 1×1', () => {
    const table = OBJECT_KIND_ENTRIES.find((e) => e.id === 'table')
    expect(table?.defaultScale).toEqual({ w: 2, h: 2 })
    const rock = OBJECT_KIND_ENTRIES.find((e) => e.id === 'rock')
    expect(rock?.defaultScale).toEqual({ w: 2, h: 2 })
    const tree = OBJECT_KIND_ENTRIES.find((e) => e.id === 'tree')
    expect(tree?.defaultScale).toEqual({ w: 2, h: 2 })
    const chair = OBJECT_KIND_ENTRIES.find((e) => e.id === 'chair')
    expect(chair?.defaultScale).toBeUndefined()
  })

  it('does not expose a scale list anymore (discrete size removed, этап 32)', () => {
    for (const entry of OBJECT_KIND_ENTRIES) {
      expect('scales' in entry).toBe(false)
    }
  })

  it('recognizes only registered kinds', () => {
    expect(isKnownKind('tree')).toBe(true)
    expect(isKnownKind('torch')).toBe(true)
    expect(isKnownKind('stairs')).toBe(false)
    expect(isKnownKind('dragon')).toBe(false)
    expect(isKnownKind('door')).toBe(false)
    // Свойства прототипа не должны проходить guard.
    expect(isKnownKind('toString')).toBe(false)
    expect(isKnownKind('constructor')).toBe(false)
    expect(isKnownKind('')).toBe(false)
  })
})

describe('object variants', () => {
  const objectKeys = new Set(Object.keys(textureManifest.objectTextures))

  it('gives every kind at least one variant with a unique imageId', () => {
    const seen = new Set<string>()
    for (const entry of OBJECT_KIND_ENTRIES) {
      expect(entry.variants.length).toBeGreaterThan(0)
      for (const variant of entry.variants) {
        expect(variant.imageId.length).toBeGreaterThan(0)
        expect(seen.has(variant.imageId)).toBe(false)
        seen.add(variant.imageId)
      }
    }
  })

  it('has a label key for every variant in both locales', () => {
    for (const entry of OBJECT_KIND_ENTRIES) {
      for (const variant of entry.variants) {
        expect(resolveKey(ru, variant.labelKey)).toBeDefined()
        expect(resolveKey(en, variant.labelKey)).toBeDefined()
      }
    }
  })

  it('references only imageIds present in the texture manifest', () => {
    for (const entry of OBJECT_KIND_ENTRIES) {
      for (const variant of entry.variants) {
        expect(objectKeys.has(variant.imageId)).toBe(true)
      }
    }
  })

  it('covers every manifest object texture by a variant or a door catalog image', () => {
    const doorImageIds = new Set(DOOR_CATALOG.map((entry) => entry.imageId))
    for (const imageId of objectKeys) {
      const ownedByKind = OBJECT_KIND_ENTRIES.some((entry) =>
        entry.variants.some((variant) => variant.imageId === imageId),
      )
      expect(ownedByKind || doorImageIds.has(imageId)).toBe(true)
    }
  })
})

describe('variantsForKind / defaultImageIdForKind / isVariantOfKind', () => {
  it('returns the kind variants and the first imageId as default', () => {
    expect(variantsForKind('table').map((v) => v.imageId)).toEqual(['table-wooden', 'table-round'])
    expect(defaultImageIdForKind('table')).toBe('table-wooden')
    expect(defaultImageIdForKind('ladder')).toBe('ladder-wooden')
    expect(variantsForKind('unknown')).toEqual([])
    expect(defaultImageIdForKind('unknown')).toBeUndefined()
  })

  it('accepts a variant of the kind and rejects a foreign one', () => {
    expect(isVariantOfKind('tree-green', 'tree')).toBe(true)
    expect(isVariantOfKind('table-round', 'tree')).toBe(false)
    expect(isVariantOfKind('nope', 'tree')).toBe(false)
  })
})

describe('footprint utilities', () => {
  it('objectFootprint returns 1×1 for objects without scale', () => {
    const o = obj(1, 2, 3)
    expect(objectFootprint(o)).toEqual({ x: 2, y: 3, w: 1, h: 1 })
  })

  it('objectFootprint uses scale when present', () => {
    const o = obj(1, 2, 3, 3, 2)
    expect(objectFootprint(o)).toEqual({ x: 2, y: 3, w: 3, h: 2 })
  })

  it('objectFootprint keeps float coordinates (world cells)', () => {
    const o = obj(1, 2.25, 3.5, 2, 1)
    expect(objectFootprint(o)).toEqual({ x: 2.25, y: 3.5, w: 2, h: 1 })
  })

  it('rectsOverlap detects overlapping float rectangles', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 })).toBe(true)
    expect(rectsOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 1, w: 1, h: 1 })).toBe(false)
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 1 }, { x: 0, y: 1, w: 2, h: 1 })).toBe(false)
    expect(rectsOverlap({ x: 0, y: 0, w: 3, h: 3 }, { x: 1, y: 1, w: 1, h: 1 })).toBe(true)
    expect(rectsOverlap({ x: 0.5, y: 0.5, w: 1, h: 1 }, { x: 1, y: 1, w: 1, h: 1 })).toBe(true)
    expect(rectsOverlap({ x: 0.5, y: 0.5, w: 1, h: 1 }, { x: 2, y: 1, w: 1, h: 1 })).toBe(false)
  })

  it('footprintInBounds constrains only the origin (overhang allowed)', () => {
    expect(footprintInBounds(obj(1, 0, 0))).toBe(true)
    expect(footprintInBounds(obj(1, 2.5, 3.25, 2, 2))).toBe(true)
    // Правый-нижний край может свисать: origin валиден.
    expect(footprintInBounds(obj(1, 9, 9, 2, 2))).toBe(true)
    expect(footprintInBounds(obj(1, -1, 0))).toBe(false)
    expect(footprintInBounds(obj(1, 0, -0.5))).toBe(false)
    expect(
      footprintInBounds({ id: 1, kindId: 'table', x: Number.NaN, y: 0, imageId: 'table-wooden' }),
    ).toBe(false)
  })

  it('isFootprintFree detects overlapping and non-overlapping areas', () => {
    const objects = [obj(1, 0, 0, 2, 2), obj(2, 5, 5)]
    expect(isFootprintFree(objects, 3, 3, 2, 2)).toBe(true) // no overlap
    expect(isFootprintFree(objects, 4, 4, 2, 2)).toBe(false) // overlaps object 2 at (5,5)
    expect(isFootprintFree(objects, 4, 4, 1, 1)).toBe(true) // (4,4) doesn't overlap
    expect(isFootprintFree(objects, 1.5, 1.5, 1, 1)).toBe(false) // float overlap
  })

  it('topmostObjectAt returns the last object whose footprint contains the point', () => {
    const objects = [obj(1, 0, 0, 2, 2), obj(2, 1, 1)]
    expect(topmostObjectAt(objects, 1, 1)?.id).toBe(2)
    expect(topmostObjectAt(objects, 0, 0)?.id).toBe(1)
    expect(topmostObjectAt(objects, 1.5, 1.5)?.id).toBe(2)
    expect(topmostObjectAt(objects, 5, 5)).toBeUndefined()
  })
})

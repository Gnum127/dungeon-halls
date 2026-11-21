import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ObjectCategory, ObjectKindEntry, ObjectKindId } from '../model/objects'
import { OBJECT_KIND_ENTRIES } from '../model/objects'
import styles from './ObjectPalette.module.css'

const CATEGORY_ORDER: ObjectCategory[] = ['structural', 'furniture', 'dungeon']

const CATEGORY_LABELS: Record<ObjectCategory, string> = {
  structural: 'editor.objects.categories.structural',
  furniture: 'editor.objects.categories.furniture',
  dungeon: 'editor.objects.categories.dungeon',
}

const BY_CATEGORY = new Map<ObjectCategory, ObjectKindEntry[]>()
for (const kind of OBJECT_KIND_ENTRIES) {
  const list = BY_CATEGORY.get(kind.category) ?? []
  list.push(kind)
  BY_CATEGORY.set(kind.category, list)
}

interface ObjectPaletteProps {
  /** kindId активного инструмента-объекта, иначе null. */
  activeKindId: ObjectKindId | null
  onSelectKind: (kindId: ObjectKindId) => void
  /** Выбранный вариант отображения для будущих размещений (этап 32). */
  imageId: string
  onSelectImage: (imageId: string) => void
}

/**
 * Палитра объектов: категории и виды, выбор варианта отображения активного
 * вида. Размер и угол при построении не задаются (этап 32): размер берётся из
 * `defaultScale`, растягивание и поворот — над готовым объектом («Курсор»).
 */
export function ObjectPalette({
  activeKindId,
  onSelectKind,
  imageId,
  onSelectImage,
}: ObjectPaletteProps) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Partial<Record<ObjectCategory, boolean>>>({})

  const activeKind = activeKindId
    ? OBJECT_KIND_ENTRIES.find((entry) => entry.id === activeKindId)
    : undefined
  const variants = activeKind?.variants ?? []

  return (
    <div className={styles.palette}>
      {activeKind && variants.length > 0 && (
        <div className={styles.variantBar}>
          {variants.length === 1 ? (
            <span className={styles.variantLabel}>{t(variants[0].labelKey)}</span>
          ) : (
            <select
              className={styles.imagePick}
              aria-label={t('editor.objects.image')}
              title={t('editor.objects.image')}
              value={imageId}
              onChange={(event) => onSelectImage(event.target.value)}
            >
              {variants.map((variant) => (
                <option key={variant.imageId} value={variant.imageId}>
                  {t(variant.labelKey)}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {CATEGORY_ORDER.map((cat) => {
        const kinds = BY_CATEGORY.get(cat)
        if (!kinds || kinds.length === 0) return null
        const isCollapsed = collapsed[cat] ?? false
        return (
          <div key={cat} className={styles.categoryGroup}>
            <button
              type="button"
              className={styles.categoryHeader}
              aria-expanded={!isCollapsed}
              onClick={() => setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }))}
            >
              {t(CATEGORY_LABELS[cat])}
            </button>
            {!isCollapsed && (
              <div role="group" aria-label={t(CATEGORY_LABELS[cat])} className={styles.kindList}>
                {kinds.map((kind) => (
                  <button
                    key={kind.id}
                    type="button"
                    className={[styles.swatch, kind.id === activeKindId ? styles.selected : '']
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={kind.id === activeKindId}
                    title={t(kind.labelKey)}
                    onClick={() => onSelectKind(kind.id)}
                  >
                    <span style={{ backgroundColor: kind.color }} className={styles.dot} />
                    <span className={styles.name}>{t(kind.labelKey)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

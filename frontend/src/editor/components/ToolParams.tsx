import { useTranslation } from 'react-i18next'
import type { MapObject, TileTypeName } from '../model/types'
import type { Door } from '../model/doors'
import { DOOR_CATALOG } from '../model/doorCatalog'
import { OBJECT_KIND_ENTRIES } from '../model/objects'
import type { MapText, TextStyle } from '../model/text'
import { TILE_COLORS } from '../render/colors'
import type { EditorTool } from '../tools/editorTool'
import { TerrainPalette } from './TerrainPalette'
import { TextStyleControls } from './TextStyleControls'
import styles from './ToolParams.module.css'

export const MAX_POLYGON_VERTICES = 12
export const MIN_POLYGON_VERTICES = 3

export interface ToolParamsProps {
  tool: EditorTool
  tileType: TileTypeName
  vertexCount: number
  autoWalls: boolean
  doorImageId: string
  /** Выделенный объект (режим «Курсор»), если есть. */
  selectedObject?: MapObject
  /** Выделенная дверь (режим «Курсор»), если есть. */
  selectedDoor?: Door
  /** Выделенная надпись (режим «Курсор»), если есть (этап 37). */
  selectedText?: MapText
  onSelectTile: (tileType: TileTypeName) => void
  onToggleEraser: () => void
  onVertexCountChange: (count: number) => void
  onAutoWallsChange: (value: boolean) => void
  onDoorImageChange: (imageId: string) => void
  onObjectImageChange: (imageId: string) => void
  /** Правка стиля: выделенной надписи — команда, новой — настройка инструмента. */
  onTextStyleChange: (patch: Partial<TextStyle>) => void
}

function kindVariants(kindId: string) {
  return OBJECT_KIND_ENTRIES.find((entry) => entry.id === kindId)?.variants ?? []
}

/**
 * Боковая панель параметров активного инструмента (нижняя плашка выбирает
 * сам инструмент). Для фигур — покрытие, ластик, вершины, авто-стены; для
 * двери — текстура; для «Курсора» с выделением — параметры выделенной
 * сущности (этап 28): текстура/размер/поворот объекта либо текстура двери.
 */
export function ToolParams(props: ToolParamsProps) {
  const { t } = useTranslation()
  const { tool } = props

  if (tool.type === 'cursor' && props.selectedText) {
    return (
      <div className={styles.params} role="group" aria-label={t('editor.toolParams.label')}>
        <span className={styles.fillName}>{t('editor.toolParams.selectedText')}</span>
        <TextStyleControls
          key={props.selectedText.id}
          style={props.selectedText.style}
          onChange={props.onTextStyleChange}
        />
      </div>
    )
  }

  if (tool.type === 'cursor' && (props.selectedObject || props.selectedDoor)) {
    const object = props.selectedObject
    const variants = object ? kindVariants(object.kindId) : []
    return (
      <div className={styles.params} role="group" aria-label={t('editor.toolParams.label')}>
        <span className={styles.fillName}>
          {t(object ? 'editor.toolParams.selectedObject' : 'editor.toolParams.selectedDoor')}
        </span>
        {object && (
          <>
            {variants.length === 1 ? (
              <span className={styles.fillName}>{t(variants[0].labelKey)}</span>
            ) : variants.length > 1 ? (
              <label className={styles.field}>
                <span>{t('editor.toolParams.texture')}</span>
                <select
                  value={object.imageId}
                  onChange={(event) => props.onObjectImageChange(event.target.value)}
                >
                  {variants.map((variant) => (
                    <option key={variant.imageId} value={variant.imageId}>
                      {t(variant.labelKey)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </>
        )}
        {props.selectedDoor && (
          <label className={styles.field}>
            <span>{t('editor.toolParams.doorTexture')}</span>
            <select
              value={props.selectedDoor.imageId}
              onChange={(event) => props.onDoorImageChange(event.target.value)}
            >
              {DOOR_CATALOG.map((entry) => (
                <option key={entry.imageId} value={entry.imageId}>
                  {t(entry.labelKey)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    )
  }

  if (tool.type === 'region-rect' || tool.type === 'region-polygon') {
    const erasing = tool.tileType === 'empty'
    return (
      <div className={styles.params} role="group" aria-label={t('editor.toolParams.label')}>
        <TerrainPalette selected={props.tileType} onSelect={props.onSelectTile} />
        <div className={styles.fillRow}>
          {/* Цвет свотча — data-driven значение палитры рендера, не оформительский стиль. */}
          <span
            className={styles.fillSwatch}
            style={{ backgroundColor: TILE_COLORS[props.tileType] }}
            aria-hidden="true"
          />
          <span className={styles.fillName}>
            {erasing ? t('editor.toolParams.erases') : t(`editor.tiles.${props.tileType}`)}
          </span>
        </div>
        <button
          type="button"
          className={[styles.button, erasing ? styles.selected : ''].filter(Boolean).join(' ')}
          aria-pressed={erasing}
          onClick={props.onToggleEraser}
        >
          {t('editor.toolParams.eraser')}
        </button>
        {tool.type === 'region-polygon' && (
          <label className={styles.field}>
            <span>{t('editor.toolParams.vertices')}</span>
            <input
              type="number"
              min={MIN_POLYGON_VERTICES}
              max={MAX_POLYGON_VERTICES}
              step={1}
              value={props.vertexCount}
              onChange={(event) => {
                const next = Number(event.target.value)
                if (
                  Number.isInteger(next) &&
                  next >= MIN_POLYGON_VERTICES &&
                  next <= MAX_POLYGON_VERTICES
                ) {
                  props.onVertexCountChange(next)
                }
              }}
            />
          </label>
        )}
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={props.autoWalls}
            onChange={(event) => props.onAutoWallsChange(event.target.checked)}
          />
          {t('editor.toolParams.autoWalls')}
        </label>
      </div>
    )
  }

  if (tool.type === 'door') {
    return (
      <div className={styles.params} role="group" aria-label={t('editor.toolParams.label')}>
        <label className={styles.field}>
          <span>{t('editor.toolParams.doorTexture')}</span>
          <select
            value={props.doorImageId}
            onChange={(event) => props.onDoorImageChange(event.target.value)}
          >
            {DOOR_CATALOG.map((entry) => (
              <option key={entry.imageId} value={entry.imageId}>
                {t(entry.labelKey)}
              </option>
            ))}
          </select>
        </label>
      </div>
    )
  }

  if (tool.type === 'stairs') {
    return <p className={styles.hint}>{t('editor.toolParams.stairsHint')}</p>
  }

  if (tool.type === 'text') {
    return (
      <div className={styles.params} role="group" aria-label={t('editor.toolParams.label')}>
        <p className={styles.hint}>{t('editor.toolParams.textHint')}</p>
        <TextStyleControls style={tool.style} onChange={props.onTextStyleChange} />
      </div>
    )
  }

  if (tool.type === 'cursor' || tool.type === 'pan') {
    return (
      <p className={styles.hint}>
        {tool.type === 'pan' ? t('editor.toolParams.panHint') : t('editor.toolParams.cursorHint')}
      </p>
    )
  }

  // object / wall / light: у инструментов нет параметров в этой панели.
  return null
}

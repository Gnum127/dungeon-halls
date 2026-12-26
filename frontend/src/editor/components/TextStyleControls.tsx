import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MAX_TEXT_FONT_SIZE,
  MIN_TEXT_FONT_SIZE,
  TEXT_ALIGNS,
  TEXT_FONT_FAMILIES,
  isValidTextFontSize,
} from '../model/text'
import type { TextAlign, TextStyle } from '../model/text'
import styles from './TextStyleControls.module.css'

export interface TextStyleControlsProps {
  style: TextStyle
  onChange: (patch: Partial<TextStyle>) => void
}

const ALIGN_LABEL_KEYS: Record<TextAlign, string> = {
  left: 'editor.textStyle.alignLeft',
  center: 'editor.textStyle.alignCenter',
  right: 'editor.textStyle.alignRight',
}

/** Линии выравнивания: длина и отступ строк зависят от края. */
function AlignIcon({ align }: { align: TextAlign }) {
  const rows = [
    { y: 3, width: 12 },
    { y: 6.5, width: align === 'center' ? 8 : 12 },
    { y: 10, width: align === 'right' ? 8 : 10 },
    { y: 13.5, width: align === 'center' ? 6 : 8 },
  ]
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      {rows.map((row) => {
        const x = align === 'left' ? 2 : align === 'right' ? 14 - row.width : 8 - row.width / 2
        return (
          <line
            key={row.y}
            x1={x}
            x2={x + row.width}
            y1={row.y}
            y2={row.y}
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        )
      })}
    </svg>
  )
}

/**
 * Общие элементы настройки стиля надписи (этап 37): размер и семейство
 * шрифта, выравнивание, жирность, курсив, подчёркивание. Используются и в
 * боковой панели (`ToolParams`), и во всплывающей панели над текстом.
 */
export function TextStyleControls({ style, onChange }: TextStyleControlsProps) {
  const { t } = useTranslation()
  // Черновик поля размера: промежуточный ввод («4» перед «40») не
  // откатывается контролируемым input; валидное значение коммитится сразу,
  // внешняя смена размера (другой текст, undo/redo) подтягивает черновик.
  const [fontSizeDraft, setFontSizeDraft] = useState(String(style.fontSize))
  const [syncedFontSize, setSyncedFontSize] = useState(style.fontSize)
  if (style.fontSize !== syncedFontSize) {
    setSyncedFontSize(style.fontSize)
    setFontSizeDraft(String(style.fontSize))
  }

  return (
    <div className={styles.controls} role="group" aria-label={t('editor.textStyle.label')}>
      <label className={styles.field}>
        <span>{t('editor.textStyle.fontSize')}</span>
        <input
          type="number"
          min={MIN_TEXT_FONT_SIZE}
          max={MAX_TEXT_FONT_SIZE}
          step={1}
          value={fontSizeDraft}
          onChange={(event) => {
            const raw = event.target.value
            setFontSizeDraft(raw)
            const next = Number(raw)
            if (isValidTextFontSize(next)) onChange({ fontSize: next })
          }}
          onBlur={() => {
            if (!isValidTextFontSize(Number(fontSizeDraft))) {
              setFontSizeDraft(String(style.fontSize))
            }
          }}
        />
      </label>
      <label className={styles.field}>
        <span>{t('editor.textStyle.fontFamily')}</span>
        <select
          value={style.fontFamily}
          onChange={(event) =>
            onChange({ fontFamily: event.target.value as TextStyle['fontFamily'] })
          }
        >
          {TEXT_FONT_FAMILIES.map((family) => (
            <option key={family} value={family}>
              {t(`editor.textStyle.families.${family}`)}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.rows}>
        <div className={styles.group} role="group" aria-label={t('editor.textStyle.align')}>
          {TEXT_ALIGNS.map((align) => {
            const label = t(ALIGN_LABEL_KEYS[align])
            const active = style.align === align
            return (
              <button
                key={align}
                type="button"
                className={[styles.toggle, active ? styles.active : ''].filter(Boolean).join(' ')}
                aria-label={label}
                aria-pressed={active}
                title={label}
                onClick={() => onChange({ align })}
              >
                <AlignIcon align={align} />
              </button>
            )
          })}
        </div>

        <div className={styles.group}>
          <button
            type="button"
            className={[styles.toggle, style.bold ? styles.active : ''].filter(Boolean).join(' ')}
            aria-label={t('editor.textStyle.bold')}
            aria-pressed={style.bold}
            title={t('editor.textStyle.bold')}
            onClick={() => onChange({ bold: !style.bold })}
          >
            <span className={styles.bold}>B</span>
          </button>
          <button
            type="button"
            className={[styles.toggle, style.italic ? styles.active : ''].filter(Boolean).join(' ')}
            aria-label={t('editor.textStyle.italic')}
            aria-pressed={style.italic}
            title={t('editor.textStyle.italic')}
            onClick={() => onChange({ italic: !style.italic })}
          >
            <span className={styles.italic}>I</span>
          </button>
          <button
            type="button"
            className={[styles.toggle, style.underline ? styles.active : '']
              .filter(Boolean)
              .join(' ')}
            aria-label={t('editor.textStyle.underline')}
            aria-pressed={style.underline}
            title={t('editor.textStyle.underline')}
            onClick={() => onChange({ underline: !style.underline })}
          >
            <span className={styles.underline}>U</span>
          </button>
        </div>
      </div>
    </div>
  )
}

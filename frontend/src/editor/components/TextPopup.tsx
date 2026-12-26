import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_TEXT_LENGTH, isValidTextContent, textBounds } from '../model/text'
import type { MapText, TextStyle } from '../model/text'
import type { Viewport } from '../render/viewport'
import { TextStyleControls } from './TextStyleControls'
import styles from './TextPopup.module.css'

export interface TextPopupProps {
  text: MapText
  viewport: Viewport
  onContentChange: (content: string) => void
  onStyleChange: (patch: Partial<TextStyle>) => void
}

/** Зазор между надписью и панелью в экранных пикселях. */
const POPUP_GAP = 8
/** Минимальный отступ сверху, чтобы панель не уезжала за край холста. */
const POPUP_SAFE_TOP = 150
/** Ширина панели `16rem` при базовом размере шрифта — для клампа по краям. */
const POPUP_WIDTH = 256
/** Оценка высоты панели — чтобы не выпустить её за нижний край холста. */
const POPUP_ESTIMATED_HEIGHT = 224
/** Минимальный отступ панели от краёв холста. */
const POPUP_MARGIN = 8

/**
 * Всплывающая панель настроек надписи прямо над ней на холсте (этап 37):
 * содержимое (черновик с коммитом на blur/Ctrl+Enter, Esc отменяет) и стиль.
 * Позиционируется по приближённым границам текста и вьюпорту; если сверху
 * места нет — раскрывается под надписью. `key={text.id}` у родителя
 * пересоздаёт черновик при смене выделенного текста.
 */
export function TextPopup({ text, viewport, onContentChange, onStyleChange }: TextPopupProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(text.content)
  const [syncedContent, setSyncedContent] = useState(text.content)

  // Внешние изменения (undo/redo, смена текста) подтягивают черновик во время
  // рендера — без эффекта и лишнего каскадного рендера.
  if (text.content !== syncedContent) {
    setSyncedContent(text.content)
    setDraft(text.content)
  }

  const bounds = textBounds(text)
  const { cellSize, offsetX, offsetY } = viewport
  const width = Math.max(viewport.width, 0)
  const height = Math.max(viewport.height, 0)
  const centerX = (bounds.x + bounds.width / 2) * cellSize - offsetX
  const top = bounds.y * cellSize - offsetY
  const bottom = (bounds.y + bounds.height) * cellSize - offsetY
  const placeBelow = top < POPUP_SAFE_TOP
  // Полуширина видимой панели: `16rem`, но не шире холста минус отступы.
  const halfWidth = Math.min(POPUP_WIDTH / 2, Math.max((width - 2 * POPUP_MARGIN) / 2, 0))
  const left =
    width > 0
      ? Math.min(
          Math.max(centerX, halfWidth + POPUP_MARGIN),
          Math.max(width - halfWidth - POPUP_MARGIN, halfWidth + POPUP_MARGIN),
        )
      : centerX
  const rawTop = placeBelow ? bottom + POPUP_GAP : top - POPUP_GAP
  const clampedTop = placeBelow
    ? Math.max(
        POPUP_MARGIN,
        Math.min(rawTop, Math.max(POPUP_MARGIN, height - POPUP_ESTIMATED_HEIGHT - POPUP_MARGIN)),
      )
    : rawTop
  const popupStyle: CSSProperties = {
    left: `${left}px`,
    top: `${clampedTop}px`,
    transform: placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
  }

  function commit() {
    if (!isValidTextContent(draft)) {
      // Пустой/слишком длинный черновик не коммитим — возвращаем текущий текст.
      setDraft(text.content)
      return
    }
    if (draft !== text.content) onContentChange(draft)
  }

  return (
    <div
      className={styles.popup}
      style={popupStyle}
      role="group"
      aria-label={t('editor.textPopup.label')}
    >
      <label className={styles.contentField}>
        <span>{t('editor.textPopup.content')}</span>
        <textarea
          rows={2}
          maxLength={MAX_TEXT_LENGTH}
          value={draft}
          placeholder={t('editor.textPopup.placeholder')}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              setDraft(text.content)
              event.stopPropagation()
            } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              commit()
            }
          }}
        />
      </label>
      <TextStyleControls style={text.style} onChange={onStyleChange} />
    </div>
  )
}

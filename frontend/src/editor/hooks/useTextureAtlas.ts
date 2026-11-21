import { useEffect, useState } from 'react'
import { loadTextureManifest, loadTextures } from '../render/sprites/loader'
import type { TextureAtlas } from '../render/sprites/loader'
import { TEXTURE_MANIFEST_PATH } from '../render/sprites/manifest'

/**
 * Атлас текстур — настройка просмотра (не модель карты), поэтому живёт в
 * React-состоянии EditorPage и прокидывается в CanvasView и MapFileActions.
 * Режима «цвета/спрайты» нет: текстуры грузятся всегда, отсутствие
 * атласа/текстуры = цветной fallback. Отсутствие/невалидность манифеста —
 * нормальный путь (null), не падение.
 */
export function useTextureAtlas(): TextureAtlas | null {
  const [atlas, setAtlas] = useState<TextureAtlas | null>(null)

  useEffect(() => {
    let cancelled = false
    loadTextureManifest(TEXTURE_MANIFEST_PATH)
      .then((manifest) => (manifest ? loadTextures(manifest) : null))
      .then((loaded) => {
        if (!cancelled) setAtlas(loaded)
      })
      .catch(() => {
        // loadTextureManifest/loadTextures уже гасят отказы; страховка от правок.
        if (!cancelled) setAtlas(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return atlas
}

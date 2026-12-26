import type { ObjectKindId } from '../model/objects'
import type { TextStyle } from '../model/text'
import type { ObjectScale, TileTypeName } from '../model/types'

/**
 * Активный инструмент редактора. Выбирается на нижней панели (курсор,
 * перетаскивание, фигуры, дверь, текст) и в палитре объектов.
 * «Ластик» — региональные инструменты с `tileType: 'empty'`.
 * `wall`/`light` сохранены, но их UI убран (этапы 21/24): значения достижимы
 * только из кода/будущих этапов.
 */
export type EditorTool =
  | { readonly type: 'cursor' }
  | { readonly type: 'pan' }
  | {
      readonly type: 'object'
      readonly kindId: ObjectKindId
      readonly scale: ObjectScale
      /** Выбранный вариант отображения для будущих размещений (этап 32). */
      readonly imageId: string
    }
  | { readonly type: 'region-rect'; readonly tileType: TileTypeName }
  | {
      readonly type: 'region-polygon'
      readonly tileType: TileTypeName
      readonly vertices: number
    }
  | { readonly type: 'wall' }
  | { readonly type: 'door'; readonly imageId: string }
  | { readonly type: 'stairs' }
  | { readonly type: 'light' }
  /** Размещение надписи: `style` применяется к новой надписи (этап 37). */
  | { readonly type: 'text'; readonly style: TextStyle }

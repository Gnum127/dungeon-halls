# Спецификация: Этапы 31–36 — Чертоги подземелий

> **Статус: архив (исторический документ).** Этапы 31–36 выполнены.
> Актуальное состояние — `docs/architecture.md`, `docs/frontend-guidelines.md`.
>
> **Контекст (на момент написания):** этапы 25–30 завершены. Полуклеточная точность, двери без
> привязки к стене, per-instance изображения, выделение сущностей, линии сетки,
> текстурный пайплайн (sprites/tiles + sprites/objects).

> **Текущее состояние ключевых модулей:**
> - `model/objects.ts` — реестр видов с `imagePool: string[]` (ссылки на element-images).
> - `render/sprites/` — два манифеста: `sprites/manifest.json` (текстуры) и
>   `element-images/manifest.json` (варианты-заглушки 178–180 байт).
> - `sprites/objects/` — настоящие картинки (~1 МБ каждая), `element-images/` —
>   цветные квадраты-заглушки (кроме `ladder-wooden.png`).
> - Двери: `Door { id, a, b, imageId }`, хит-тест по отрезку, радиус 0.15.
> - Лестницы: `StairsPolygon { id, polygon }`, строятся 3 кликами, не редактируются.
> - Объекты: `MapObject.imageId: string | null | undefined`, ресайз по целым клеткам.

> **Важно:** сохранённых старых карт нет, обратную совместимость не поддерживаем.
> Можно свободно менять модель (schema v6) и манифесты.

---

## Этап 31. Стены и панель «Ландшафт»

Пункты пользователя: 1, 2.

### 31.1 Толщина стен ×⅓ + один чёрный цвет

**Файл:** `editor/model/wallSegments.ts`

- `DEFAULT_WALL_THICKNESS = 0.5` → `0.167` (⅙ клетки ≈ 10.7px при 64px/клетку).

**Файл:** `editor/render/colors.ts`

- Удалить `WALL_BODY_COLOR` и `WALL_LINE_COLOR` (сейчас двухцветная отрисовка:
  тело `#332c4a` + тонкий контур `#1d1a2e`).
- Добавить один `WALL_COLOR = '#000000'`.

**Файл:** `editor/render/renderMap.ts` → `drawWall`

- Один проход отрисовки вместо двух: `ctx.strokeStyle = WALL_COLOR`,
  `ctx.lineWidth = Math.max(2, wall.thickness * cellSize)`.
- Убрать второй проход (тонкий контур поверх тела).

**Проверить паритет печати:** `editor/print/svg.ts` и PDF-рендер — если
используют собственные константы цветов/толщины стен, обновить на `WALL_COLOR`.

### 31.2 Убрать «Стену» и «Ластик» из палитры ландшафта

**Файл:** `editor/components/TerrainPalette.tsx`

- Отфильтровать `TILE_TYPES`: исключить `'empty'` и `'wall'` из отображаемого
  списка свотчей.
- Сам массив `TILE_TYPES` в `shared/tiles.ts` НЕ трогать (модель регионов
  использует `'empty'` для ластика).

**Проверка:** кнопка «Стереть область» (`toolParams.eraser` в ToolParams)
остаётся и работает; свотчи «Стена» и «Ластик» исчезают.

### 31.3 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: стены тонкие и чёрные (один цвет)
- [ ] Ручная: в палитре нет «Стены» и «Ластика», «Стереть область» работает

---

## Этап 32. Объекты: текстуры, варианты и панель

Пункты пользователя: 3 (3.1–3.2.7), 12 (частично).

Ключевое решение: **директория `element-images/` больше не нужна.** Все варианты
объектов и дверей переезжают в `public/sprites/objects/`. Манифест текстур
расширяется до карты `imageId → path` (по вариантам, а не по видам).

### 32.1 Снести element-images, варианты → sprites/objects

**Файлы:**
- Удалить `public/element-images/` целиком.
- `editor/render/sprites/manifest.ts`:
  - Удалить `ELEMENT_IMAGE_MANIFEST_VERSION`, `ELEMENT_IMAGE_MANIFEST_PATH`,
    `ElementImageManifest`, `validateElementManifest`.
  - `objectTextures` теперь `Record<imageId, path>`, где ключ — стабильный
    slug варианта (например `table-wooden`, `table-round`, `door-iron`).
- `editor/render/sprites/loader.ts`:
  - Удалить `elementImages`, `resolveElementImages`, `loadElementManifest`.
  - `TextureAtlas.objectTextures` → `Partial<Record<string, HTMLImageElement>>`
    (ключ — imageId варианта).
- `editor/render/renderMap.ts` → `resolveObjectImage`:
  - Упростить: `return textures?.objectTextures[object.imageId]` (imageId
    теперь всегда конкретный слаг). Fallback на цвет при отсутствии.
- `editor/hooks/useTextureAtlas.ts`: убрать загрузку element-manifest.
- `editor/model/doorCatalog.ts`: перевести на slugs из sprites/objects.

**Манифест** `public/sprites/manifest.json` (новый `objectTextures`):

```json
"objectTextures": {
  "table-wooden":  { "path": "sprites/objects/table_wooden.png" },
  "table-round":   { "path": "sprites/objects/table_round.png" },
  "chair-wooden":  { "path": "sprites/objects/chair_wooden.png" },
  "chair-stool":   { "path": "sprites/objects/chair_stool.png" },
  "chest-wooden":  { "path": "sprites/objects/chest_wooden.png" },
  "chest-metal":   { "path": "sprites/objects/chest_metal.png" },
  "chest-mimic":   { "path": "sprites/objects/chest_mimic.png" },
  "barrel-wooden": { "path": "sprites/objects/barrel_wooden.png" },
  "barrel-broken": { "path": "sprites/objects/barrel_broken.png" },
  "torch-wall":    { "path": "sprites/objects/torch_wall.png" },
  "torch-stand":   { "path": "sprites/objects/torch_stand.png" },
  "bush-green":    { "path": "sprites/objects/bush_green.png" },
  "bush-barren":   { "path": "sprites/objects/bush_barren.png" },
  "tree-green":    { "path": "sprites/objects/tree_oak.png" },
  "tree-barren":   { "path": "sprites/objects/tree_barren.png" },
  "rock-boulder":  { "path": "sprites/objects/rock_boulder.png" },
  "rock-cave":     { "path": "sprites/objects/rock_cave.png" },
  "ladder-wooden": { "path": "sprites/objects/ladder_wooden.png" },
  "door-wooden":   { "path": "sprites/objects/door_wooden.png" },
  "door-iron":     { "path": "sprites/objects/door_iron.png" },
  "door-stone":    { "path": "sprites/objects/door_stone.png" }
}
```

### 32.2 Реестр видов: варианты с русскими названиями

**Файл:** `editor/model/objects.ts`

- Заменить `imagePool: string[]` и `defaultImage` на `variants`:
  ```ts
  interface ObjectVariant {
    readonly imageId: string
    readonly labelKey: string
  }
  ```
- В реестре каждому виду — массив `variants: ObjectVariant[]`.

Полный список (порядок = порядок в UI, первый = «дефолт» для размещения):

| Вид | Варианты (imageId — labelKey) |
|-----|-------------------------------|
| table | `table-wooden` — «Стол», `table-round` — «Круглый стол» |
| chair | `chair-wooden` — «Стул», `chair-stool` — «Табурет» |
| chest | `chest-wooden` — «Деревянный сундук», `chest-metal` — «Металлический сундук», `chest-mimic` — «Мимик» |
| barrel | `barrel-wooden` — «Бочка», `barrel-broken` — «Разрушенная бочка» |
| torch | `torch-wall` — «Настенный», `torch-stand` — «Напольный» |
| bush | `bush-green` — «Зеленый», `bush-barren` — «Без листьев» |
| tree | `tree-green` — «Зеленое», `tree-barren` — «Без листьев» |
| rock | `rock-boulder` — «Валун», `rock-cave` — «Пещерный» |
| ladder | `ladder-wooden` — «Вертикальная» (один) |

**i18n** (`ru.json` / `en.json`): добавить ключи для каждого варианта,
например `editor.objects.variants.tableRound`, `…chestMetal`, и т.д.
(уникальный slug на вариант).

**Модель** `MapObject`:
- `imageId: string | null | undefined` → `imageId: string` (всегда конкретный
  вариант; первый из `variants` — дефолт при `addObject` без указания).
- Обновить `editor/model/types.ts`, `commands.ts` (`addObject`, `setObjectImage`,
  `updateObject`, `assertValidObject`), `io.ts`.
- Убрать команду/смысл «без текстуры» (`null`) и «по умолчанию» (`undefined`):
  объект всегда рендерится текстурой выбранного варианта, fallback на цвет —
  только при незагруженном файле.

**Размер (решение автора — «размер» как дискретная настройка убирается):**
- `ObjectScale` как выбираемая пользователем величина исчезает. Поскольку
  объект можно плавно растягивать (этап 35.2), дискретные пресеты 1×1/1×2/2×2
  не нужны.
- Удалить из реестра поле `scales` и функцию `cycleScale`.
- Оставить только стартовый размер при размещении `defaultScale`:
  - `table` → `{ w: 2, h: 2 }` (было 2×1);
  - `tree` → `{ w: 2, h: 2 }` (уже);
  - `rock` → `{ w: 2, h: 2 }` (уже);
  - остальные → `{ w: 1, h: 1 }` (дефолт, можно не хранить в реестре).
- Модель `MapObject.scale` остаётся (float-размер после ресайза), но больше
  НЕ ограничивается списком пресетов (см. 35.2).

### 32.3 Генерация недостающих изображений

Передать агенту-генератору (`gemini-3.1-flash-image`) список новых вариантов
(их сейчас нет в `sprites/objects/`): см. обновлённый
`docs/texture-generation-guide.md`. Новые файлы (по стилю существующих):

- `table_round.png`, `chair_stool.png`, `chest_metal.png`, `chest_mimic.png`,
  `barrel_broken.png`, `torch_stand.png`, `bush_barren.png`, `tree_barren.png`,
  `rock_cave.png`, `door_iron.png`, `door_stone.png`.

### 32.4 Панель «Объекты»: убрать «По умолчанию»/«Без текстуры»

**Файл:** `editor/components/ObjectPalette.tsx`

- Убрать опции «По умолчанию» (`imageDefault`) и «Без текстуры» (`imageNone`)
  из `<select>` выбора изображения.
- Если у вида ОДИН вариант — НЕ показывать `<select>`; показывать просто
  название варианта текстом в верхней части панели.
- Если вариантов несколько — `<select>` со всеми названиями (русскими).

**Файл:** `editor/components/imageSelect.ts` — упростить/удалить `NO_IMAGE_SELECT_VALUE`
(больше нет трёх состояний).

**Файл:** `editor/components/ToolParams.tsx` (панель выделенного объекта) —
тот же принцип: убрать «По умолчанию»/«Без текстуры»; одиночный вариант без
выпадающего списка.

### 32.5 Панель «Объекты»: убрать размер и кнопку sizeButton

**Файл:** `editor/components/ObjectPalette.tsx` + `ObjectPalette.module.css`

- Убрать кнопку `sizeButton` (▦), бейдж `scaleBadge` (w×h) и цикл `onResize`
  ПОЛНОСТЬЮ — размер больше не выбирается и не показывается в палитре
  (решение автора: растягивание заменяет дискретный размер).
- Убрать `scaleBadge` из строки каждого свотча в списке видов.
- Убрать из `ObjectPaletteProps`: `objectScale`, `onResize`.

**Файл:** `editor/components/EditorPage.tsx`

- Убрать стейт `objectScale`, функцию `resizeObject`, проброс `objectScale`/
  `onResize` в `ObjectPalette`.

### 32.6 Панель «Объекты»: убрать указание угла при построении

**Файл:** `editor/components/ObjectPalette.tsx` + `ObjectPalette.module.css`

- Убрать `rotationBar` (бейдж `{objectRotation}°` + кнопку `↻`) — указание
  угла при построении больше не нужно (поворот выполняется только над
  построенным объектом в режиме «Курсор», этап 35.3).
- Убрать из `ObjectPaletteProps`: `objectRotation`, `onRotate`.

**Файл:** `editor/components/EditorPage.tsx`

- Убрать стейт `objectRotation`, `rotateObject` (или оставить хоткей R, но
  применять его к ВЫДЕЛЕННОМУ объекту, а не к будущему размещению).

### 32.7 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: нет каталога element-images, варианты берутся из sprites/objects
- [ ] Ручная: у каждого вида русские названия вариантов
- [ ] Ручная: у одиночного варианта нет выпадающего списка
- [ ] Ручная: нет «По умолчанию»/«Без текстуры»
- [ ] Ручная: в палитре нет размера, кнопки ▦ и указания угла
- [ ] Ручная: table/tree/rock ставятся 2×2, остальные 1×1

---

## Этап 33. Двери: варианты, выделение, перетаскивание, снап

Пункты пользователя: 4, 5, 6.

### 33.1 Три варианта дверей с русскими названиями

**Файл:** `editor/model/doorCatalog.ts`

```ts
export const DOOR_CATALOG: readonly DoorCatalogEntry[] = [
  { imageId: 'door-wooden', labelKey: 'editor.doors.wooden' },  // Деревянная
  { imageId: 'door-iron',   labelKey: 'editor.doors.iron' },    // Металлическая
  { imageId: 'door-stone',  labelKey: 'editor.doors.stone' },   // Каменная
]
```

**i18n:** `ru.json`: `doors.wooden` = «Деревянная», `doors.iron` = «Металлическая»,
`doors.stone` = «Каменная»; удалить `doors.none` («Без текстуры»).

**UI** (`ToolParams.tsx`, обе ветки: инструмент «Дверь» и выделенная дверь):
убрать опцию «Без текстуры»; выпадающий список из трёх вариантов. Текстура
резолвится через `objectTextures[imageId]` (см. этап 32.1).

### 33.2 Выделение двери рамкой + перетаскивание за характерные точки

**Проблема:** хит-тест двери — по отрезку с радиусом 0.15 клетки; нужно попадать
в центр полотна. И дверь нельзя перетащить/изменить.

**Решение:**

**Хит-тест по габаритам (учитывать толщину/картинку):**
- `editor/tools/doorHitTest.ts` — расширить: расстояние до ОТРЕЗКА с учётом
  полутолщины полотна. Новый параметр `hitRadius`, вычисляемый от
  `DOOR_THICKNESS_FRACTION * cellSize` (не фиксированный 0.15).
- Или: distance to rectangle (отрезок ± thickness/2). Увеличить зону попадания
  в ~3 раза, чтобы не целиться в центр.

**Рамка выделения:** уже есть `drawDoorSelection` — оставить, но добавить ДВЕ
точки-хендла на концах `a` и `b` (как угловые хендлы объекта, квадратики).

**Перетаскивание за точки (a/b):**
- Новая команда `setDoorPoints: { kind, id, a, b }` в `commands.ts`
  (+ `applyCommand`, валидация через `assertValidDoor`).
- В `useCursorTool`: при выбранной двери определить, тянем ли за хендл `a`,
  хендл `b`, или за «тело» (перемещение всей двери целиком).
  - За хендл → перетаскивание соответствующей точки (`a` или `b`).
  - За тело → перемещение обоих концов (сдвиг двери на дельту).
- Одна drag-сессия = одна команда (coalescing).

**Файлы:**
- `editor/model/commands.ts` — `setDoorPoints`
- `editor/model/selection.ts` — `doorHandleAt(door, world, cellSize)` →
  `'a' | 'b' | 'body' | null`
- `editor/hooks/useCursorTool.ts` — ветка drag двери
- `editor/render/selectionHighlight.ts` — `drawDoorSelection` с хендлами
- `editor/components/CanvasView.tsx` — превью drag двери (живое)

### 33.3 Построение двери на точках 0.5 (середина ребра, центр)

**Проблема:** `doorEndpoints` использует `snapToCellCharacteristics`, который на
НЕпокрытой клетке даёт только 4 угла (стена — не регион, клетка «пустая»).
Нельзя начать дверь в середине ребра (0.5, 0) или центре (0.5, 0.5).

**Решение:**
- `editor/tools/doorPlacement.ts` → `doorEndpoints`: заменить
  `snapToCellCharacteristics(model, …)` на `snapToHalfGrid(…)` (всегда полная
  сетка 0.5: середины рёбер + центр).
- Это же даёт снап ко всем 9 точкам независимо от покрытия.

**При построении не подсвечивать клетку/квадрант** — уже соблюдается
(этап 26/27): дверь использует только точки-кандидаты снапа.

### 33.4 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: три варианта дверей с русскими названиями, нет «Без текстуры»
- [ ] Ручная: клик по двери срабатывает не только по центру полотна
- [ ] Ручная: дверь выделяется рамкой с двумя точками-хендлами
- [ ] Ручная: за хендл тянется один конец, за тело — вся дверь
- [ ] Ручная: дверь стартует с середины ребра и центра клетки (на стене 0.5→0.5)

---

## Этап 34. Лестницы: редактирование трёх точек

Пункт пользователя: 7.

### 34.1 Перетаскивание трёх точек лестницы в режиме «Курсор»

**Проблема:** лестница строится 3 кликами (start → base → end, 4-я вершина —
зеркало), но после построения её нельзя редактировать (только удалить).

**Решение:**

**Новая команда** `setStairsPolygon: { kind, id, polygon }` в `commands.ts`
(+ `applyCommand`, валидация `assertValidStairsPolygon`).

**Определение трёх управляющих точек** лестницы:
- Хранить их явно в модели ИЛИ вычислять из 4-угольника. Проще: хранить в
  `StairsPolygon` три исходные точки (`start`, `base`, `end`), а 4-ю вершину
  вычислять зеркалом при рендере (как в `stairsVertices`).

**Файлы:**
- `editor/model/stairs.ts` — добавить поля `start`/`base`/`end` (или функцию
  `stairsControlPoints(stairs)` → `{ start, base, end }`).
- `editor/model/commands.ts` — `setStairsPolygon`.
- `editor/model/selection.ts` — `stairsHandleAt(stairs, world, cellSize)`.
- `editor/hooks/useCursorTool.ts` — ветка drag лестницы: тянешь за одну из трёх
  точек, остальные фиксированы; коммит `setStairsPolygon`.
- `editor/render/selectionHighlight.ts` — подсветка контура + три точки-хендла.
- `editor/components/CanvasView.tsx` — живое превью редактирования.

**Важно:** при перетаскивании точек снап к 0.5 (`snapToHalfGrid`), как при
построении. Это же даёт «удаление» через выделение в режиме «Курсор» +
Delete (уже работает в `useCursorTool`).

### 34.2 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: выделенная лестница показывает три точки-хендла
- [ ] Ручная: каждую точку можно перетащить, лестница перерисовывается
- [ ] Ручная: Delete удаляет выделенную лестницу

---

## Этап 35. Объекты: видимое перетаскивание, плавный ресайз, вращение

Пункты пользователя: 8, 9, 10.

### 35.1 Видимое перетаскивание объекта

**Проблема:** при drag объект не двигается на канве — видна только рамка/хендлы,
неясно, куда он переместился.

**Решение:** во время drag (move) рисовать сам объект на промежуточной позиции.
- В `useCursorTool` (mode `'move'`) — держать `movePreview { x, y }`.
- В `CanvasView`: при активном move-превью рисовать объект (картинку) по
  превью-координатам поверх сцены (полупрозрачно, с рамкой).
- Проще: временно подменять модель для отрисовки (как `resizePreview` уже
  подменяет `selectedObject`). Аналогичный механизм для move.

**Файлы:** `editor/hooks/useCursorTool.ts`, `editor/components/CanvasView.tsx`.

### 35.2 Плавный ресайз без привязки к клеткам

**Проблема:** `editor/model/selection.ts` → `resizedFootprint` округляет границы
до целых клеток (`Math.round`). Растягивание дёргается по клеткам.

**Решение:**
- `resizedFootprint`: убрать `Math.round`, оставить float-координаты:
  - якорь — противоположный угол в float (`left0 = x`, `right0 = x + w` и т.д.),
  - движущаяся точка — `world.x`/`world.y` без округления,
  - `scale.w = right - left`, `scale.h = bottom - top` (float ≥ минимального).
- Модель `ObjectScale` — уже числа, но `assertValidObject`/`updateObject`
  требуют `Number.isInteger(w/h)`. Ослабить до `> 0` (float).
- Минимальный размер — небольшая доля клетки (например 0.25) вместо 1.
- Кламп по границам карты: `x >= 0` (origin), правая/нижняя грань может
  свисать (как у размещения).

**Файлы:** `editor/model/selection.ts`, `editor/model/commands.ts`
(валидация scale), `editor/model/types.ts` (комментарий к ObjectScale).

### 35.3 Вращение вокруг центра габарита + точка поворота

**Проблема:** поворот только хоткеем R или select'ом (0/90/180/270). Нужно
свободное вращение вокруг центра.

**Решение:**

**Модель:** `ObjectRotation = 0 | 90 | 180 | 270` → `number` (произвольный угол
в градусах). Обновить `types.ts`, `commands.ts` (валидация — конечное число),
`io.ts`, `renderMap.ts` (ctx.rotate уже принимает произвольный угол).

**Убрать указание угла при построении** (решение автора): из `EditorTool`
(`{ type: 'object' }`) и `ObjectPalette` удалить `rotation`; поворот задаётся
ТОЛЬКО после размещения через точку-хендл в режиме «Курсор». При размещении
новый объект всегда `rotation: 0`.

**Точка вращения:**
- В `drawObjectSelection` добавить хендл поворота НАД объектом (сверху по центру
  габарита, на небольшом отдалении). Иконка — кружок с полупрозрачной
  круговой стрелкой.
- `editor/model/selection.ts` → `rotationHandleAt(object, world, cellSize)`.
- `useCursorTool` (mode `'rotate'`): угол = `atan2(world - center)` в градусах,
  коммит `setObjectRotation` (команда принимает произвольный `number`).
- `renderMap.drawObject` — вращение уже вокруг центра (`ctx.translate(cx, cy)`),
  угол теперь произвольный.

**Файлы:** `editor/model/types.ts`, `editor/model/commands.ts`,
`editor/model/selection.ts`, `editor/render/selectionHighlight.ts`,
`editor/render/renderMap.ts`, `editor/hooks/useCursorTool.ts`,
`editor/components/CanvasView.tsx`, `editor/tools/editorTool.ts` (убрать rotation),
`editor/components/ToolParams.tsx` (поле поворота — произвольное число,
или убрать вовсе, раз поворот только через хендл).

### 35.4 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: при перетаскивании картинка следует за курсором
- [ ] Ручная: ресайз плавный, без прыжков по клеткам, видно растяжение картинки
- [ ] Ручная: у выделенного объекта есть точка поворота, вращение вокруг центра
- [ ] Ручная: угол поворота произвольный (не только 0/90/180/270)

---

## Этап 36. Экспорт PNG

Пункт пользователя: 11.

### 36.1 Исправить «чёрную» картинку

**Симптом:** «Экспорт PNG» формально срабатывает (файл скачивается), но
содержимое — сплошная чернота.

**Вероятная причина:** дефолтная карта 200×200 клеток при 64px/клетку даёт
холст 12800×12800 px (≈163 МП, ~655 МБ памяти). Браузер не растеризует такой
холст и `toBlob` отдаёт пустой/чёрный PNG. `renderToCanvas` проверяет только
`MAX_EXPORT_SIDE = 16384` (12800 проходит), лимит площади убран.

**Диагностика (агент обязан проверить):**
1. Воспроизвести: построить небольшую карту (например 20×20) → экспорт.
   Если маленькая карта экспортируется нормально, а 200×200 — чёрная,
   причина подтверждена (размер холста).
2. Проверить в консоли браузера ошибки/предупреждения при экспорте.

**Варианты исправления (выбрать по итогам диагностики):**
- **A. Ограничить размер экспорта:** вернуть лимит площади
  (`MAX_EXPORT_AREA`) с понятным сообщением об ошибке вместо чёрного файла;
  при превышении — статус `exportFailed` с текстом «карта слишком велика».
- **B. Уменьшить масштаб экспорта:** если карта не влезает, экспортировать с
  меньшим `cellSize` (например 32px/клетку), чтобы влезть в лимит.
- **C. Чанковый рендер:** рендерить карту по частям (полосам) и склеивать —
  сложнее, отложить при необходимости.

**Рекомендация по умолчанию:** вариант A (честный отказ с причиной) +
  опционально B (авто-снижение масштаба до влезания). C — в бэклог.

**Файлы:** `editor/tools/pngExport.ts` (лимиты, сообщение),
`editor/components/MapFileActions.tsx` (статус ошибки), i18n (текст ошибки).

### 36.2 Проверки

- [ ] `npm run lint` / `npm run test:ci` / `npm run build`
- [ ] Ручная: экспорт маленькой карты даёт корректный PNG
- [ ] Ручная: экспорт большой карты либо работает, либо честно сообщает причину
- [ ] Ручная: нет «чёрной» картинки

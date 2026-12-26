# Архитектура — Чертоги подземелий (актуальное состояние)

> Единственный документ, описывающий текущее устройство кода. История решений —
> в `docs/archive/`, паттерны и запреты — в `docs/frontend-guidelines.md`.

## Слои и модули

```
app/         App, i18n (ru.json, en.json), глобальные стили
config/      map.config.ts — размеры карты и лимиты
editor/      фича «редактор карты»
  model/     чистые типы и функции без React/DOM/Canvas
  store/     EditorStore (модель + undo/redo), useEditor на useSyncExternalStore
  hooks/     обработчики canvas-событий (useCursorTool, useRectRegionTool, …, useTextTool)
  tools/     чистые хелперы инструментов и экспорта (regions, regionCommit, objects,
             pngExport, doorHitTest, doorPlacement, stairsHitTest, stairsPlacement,
             textHitTest, editorTool, generatorAdapter, isInsideMap, regionPreview)
  render/    renderMap и слои/подсветка, colors, viewport, geometry, sprites/
  print/     buildSvg, exportMapToPdf, paginateMap (в UI скрыто)
  components/ UI: EditorPage, CanvasView, ToolRail, SectionPanel, BottomBar,
             ToolParams, TextStyleControls, TextPopup, TerrainPalette, ObjectPalette,
             MapFileActions, GeneratorPanel, LightPanel (две последние в UI не подключены)
  dom/       isEditableTarget (хоткеи не срабатывают в полях ввода)
generator/   dungeon.ts, caves.ts, rng.ts — процедурная генерация (в UI скрыто)
shared/      tiles.ts, point.ts, id.ts, random.ts
```

Направление зависимостей: `app → editor/generator → shared`, `config` — откуда
угодно. Исключение — `EditorPage` (composition root) может импортировать
`@/generator` через его `index.ts`. Публичный API фичи — её `index.ts`.

## Модель данных (MapModel v7)

`editor/model/types.ts`, `MAP_VERSION = 7`. Только v7, миграций нет.

```ts
interface MapModel {
  version: 7
  grid: { width: number; height: number; cellSize: number }  // клетки и px/клетку
  regions: TerrainRegion[]
  walls: WallSegment[]
  doors: Door[]
  stairs: StairsPolygon[]
  objects: MapObject[]
  texts: MapText[]
  lights: MapLight[]
}
```

| Сущность | Поля | Инварианты и смысл |
|----------|------|--------------------|
| `TerrainRegion` | `id`, `tileType`, `polygon: Point[]`, `zOrder` | ≥3 вершин, без самопересечений; вершины float в клетках, замыкание не хранится; `tileType` из `TILE_TYPES` (`empty` вычитает покрытие) |
| `WallSegment` | `id`, `points`, `extends: 'left'\|'right'\|'both'`, `thickness` | ≥2 точек; авто-стена — замкнутый контур (`points[0] === points[last]`, id с префиксом `auto:`), ручная — открытая ломаная; `DEFAULT_WALL_THICKNESS = 0.167` |
| `Door` | `id`, `a`, `b`, `imageId` | самостоятельный проём, не привязан к стене; `a ≠ b`; створка всегда закрыта; `imageId` — слаг из `DOOR_CATALOG` (`door-wooden` / `door-iron` / `door-stone`) |
| `StairsPolygon` | `id`, `polygon` | ≥3 вершин, без самопересечений; оверлей без заливки в данных; 4-я вершина — зеркало 3-й; управляющие точки `start`/`base`/`end` |
| `MapObject` | `id`, `kindId`, `x`, `y`, `rotation?`, `scale?`, `imageId` | `x`/`y` — float левый-верхний угол в клетках (origin ≥ 0, свисание вправо/вниз разрешено); `scale {w,h}` — float > 0 (по умолчанию 1×1); `rotation` — градусы (влияет только на рендер); `imageId` — конкретный вариант вида из `variants` |
| `MapText` | `id`, `x`, `y`, `content`, `style` | `x`/`y` — float-якорь в клетках внутри `[0,width)×[0,height)`; `content` непустой после trim, длина ≤ `MAX_TEXT_LENGTH = 200`; `style: TextStyle` — `fontSize` (целое 8…128, дефолт 24, экранные px при базовой клетке 64), `fontFamily` (`sans`/`serif`/`mono`), `bold`/`italic`/`underline`, `align` (`left`/`center`/`right`); id уникален |
| `MapLight` | `id`, `x`, `y`, `radius`, `color` | клеточные координаты; радиус 1..30 клеток; цвет hex |

Модуль надписей `model/text.ts`: валидаторы (`isValidTextFontSize`/`Content`/`Style`,
`assertValidMapText`), `DEFAULT_TEXT_STYLE`, `applyTextStylePatch`, `createMapText`,
`cloneMapText`, `splitTextLines` (нормализует CRLF/CR), `textWorldFontSize`,
`textBounds`/`textContainsPoint` — приближённые границы по строкам
(`TEXT_CHAR_WIDTH_RATIO = 0.6`, `TEXT_LINE_HEIGHT = 1.25`, bold ×1.05) для
рамки выделения, всплывающей панели и хит-теста (`tools/textHitTest.ts`).

`TILE_TYPES = ['empty', 'floor', 'grass', 'water', 'stone', 'sand', 'wall']`
(`shared/tiles.ts`); в палитре ландшафта — `floor`, `grass`, `water`, `stone`,
`sand`; ластик — инструмент фигуры с `tileType: 'empty'`.

Реестр объектов (`model/objects.ts`): виды `table`, `chair`, `chest`, `barrel`
(категория `furniture`), `torch`, `bush`, `tree`, `rock`, `ladder` (`dungeon`).
У вида `variants: { imageId, labelKey }[]` (первый — дефолт) и опциональный
`defaultScale` (у `table`, `tree`, `rock` — 2×2).

## Команды и история

`model/commands.ts`: `applyCommand(model, cmd): MapModel` — чистая функция,
возвращает новый объект; no-op не пишет историю.

Команды: `addRegion`, `removeRegion`, `addRegionWithWalls`, `setWalls`,
`addDoor`, `removeDoor`, `setDoorPoints`, `addStairs`, `removeStairs`,
`setStairsPolygon`, `addObject`, `moveObject`, `removeObject`, `setObjectImage`,
`setObjectScale`, `setObjectRotation`, `setObjectBounds`, `setDoorImage`,
`addText` (опциональные `id` и частичный `style`; по умолчанию `DEFAULT_TEXT_STYLE`
и сгенерированный id), `moveText`, `setTextContent`, `setTextStyle` (patch),
`removeText`, `addLight`, `removeLight`, `replaceMap` (замена всего документа
снимком; `MapSnapshot` включает `texts`). Все no-op при неизменных значениях не
пишут историю.

`store/EditorStore.ts`: `getModel() / subscribe() / dispatch() / undo() / redo() /
reset(model)`; стек версий модели, `HISTORY_LIMIT = 50`; новая команда после
undo сбрасывает redo-ветку. React подключается через `hooks/useEditor.ts`
(`useSyncExternalStore`).

## Поток данных

`событие canvas → хук инструмента → dispatch(command) → applyCommand → новая
модель → подписчики стора → перерисовка canvas и панелей`

- `EditorPage` — composition root: держит `store`, активный инструмент (`EditorTool`),
  выделение (`SelectedEntity`), активный раздел рейла, настройки (покрытие,
  вершины, авто-стены, вариант двери/объекта) и подключает хуки инструментов.
- `CanvasView` рисует `renderMap` и вызывает обработчики активных хуков; в режиме
  «Курсор» подменяет выделенный объект/дверь/лестницу/текст превью
  (`movePreview`/`rotatePreview`/`textPreview`) и показывает всплывающую панель
  `TextPopup` над выделенной надписью (`position: relative` у `.wrap`, панель
  позиционируется по `textBounds` и viewport).
- `tools/editorTool.ts` — union `EditorTool`: `cursor`, `pan`, `object`,
  `region-rect`, `region-polygon`, `wall`, `door`, `stairs`, `text` (`style` —
  стиль новой надписи), `light` (`wall` и `light` — скрытый код без UI).

## Авто-стены и покрытие

`model/autoWalls.ts`:

- Покрытие считается в painter-order: регионы по возрастанию `zOrder`, `empty`
  вычитает, остальные добавляют (`computeCoverage`, `polygon-clipping`).
- `computeAutoWalls(regions)` → один `WallSegment` на каждый замкнутый контур
  (внешний или дыра); id детерминированы (`auto:` + хеш контура).
- `computeWallsWithRegion` + `regionCommit.buildRegionCommand`: при включённых
  авто-стенах регион и стены коммитятся одной командой `addRegionWithWalls`
  (одна запись истории). `replaceWallLayer` сохраняет ручные стены.
- Кэш покрытия базовых регионов — `WeakMap` по массиву `model.regions`; живое
  превью объединяет кэш с одним строящимся регионом.

## Рендер

`render/renderMap.ts`: `renderMap(ctx, model, viewport, textures?, options?)` —
чистая функция, рисует в CSS-пикселях (вызывающий выставляет `setTransform(dpr,…)`).

Порядок слоёв (снизу вверх):

1. фон (`CANVAS_BACKGROUND_COLOR`);
2. регионы по `zOrder` (цвет `TILE_COLORS` + тайлинг текстур с клипом по полигону);
3. лестницы (полупрозрачная заливка + контур + ступени `stairsStepSegments`);
4. линии сетки (`drawGridLines`: белая подложка + тёмная линия);
5. точки сетки (`drawGridPoints`: яркие в углах покрытых клеток, тусклые на свободном поле);
6. объекты (текстура растянута на footprint, поворот вокруг центра);
7. стены (один проход, `WALL_COLOR = #000000`, `lineWidth = max(2, thickness·cellSize)`);
   проёмы дверей вырезают интервал + зазор 1/6 клетки (`wallRuns` в `render/geometry.ts`);
8. двери (текстура `objectTextures[imageId]` → жирная линия `DOOR_FILL_COLOR`);
9. свет — если `options.includeLight !== false` (в печати по умолчанию выключен);
10. текстовые надписи (всегда поверх всех слоёв): строки через `splitTextLines`,
    якорь — float-клетка, блок строк центрируется по вертикали (`TEXT_LINE_HEIGHT`),
    `align` задаёт `textAlign`; размер шрифта масштабируется от `cellSize`
    (`textWorldFontSize`), системные стеки `TEXT_FONT_STACKS`; сначала белая
    пиксельная обводка-контур глифов (`strokeText`, `TEXT_OUTLINE_COLOR = #ffffff`,
    `lineJoin: 'miter'`, `miterLimit: 2`), затем чёрная заливка (`fillText`,
    `TEXT_FILL_COLOR = #000000`), без фоновой плашки; подчёркивание — вручную
    по `measureText` (белая подложка + чёрная линия).

Подсветка и оверлеи: `hoverHighlight.ts` (единая точка выбора для `CanvasView`),
`snapPreview.ts`, `quadrantHighlight.ts`, `cellHighlight.ts`, `regionPreview.ts`,
`ghostPreview.ts`, `selectionHighlight.ts` (объект/дверь/текст — рамка по
приближённым границам + маркер якоря, без хендлов ресайза/поворота),
`stairsHighlight.ts`. Цвета — только из `render/colors.ts`.

## Снап и привязки

| Инструмент | Привязка |
|------------|----------|
| Прямоугольник, многогранник | `snapToHalfGrid` (шаг 0.5); границы карты проверяются до снапа (`isWorldPointInsideMap`); клик без площади — no-op |
| Дверь | `snapToHalfGrid` для обоих концов, независимо от покрытия |
| Лестница, ручная стена (скрыта) | `snapToCellCharacteristics` — 9 узлов покрытой клетки / 4 угла без покрытия |
| Объект | свободно (float); Shift — `snapToHalfGrid` |
| Курсор: объект/дверь/лестница | перемещение/ресайз/поворот; дверь и лестница — снап 0.5 при перетаскивании |
| Текст | размещение кликом — свободный float-якорь в границах карты; перетаскивание в «Курсоре» — свободно, Shift — `snapToHalfGrid`, якорь остаётся в `[0,width)×[0,height)`; выбирается первым (поверх объектов) |

Подсветка при наведении: курсор, панорама, дверь и лестница клетку не
подсвечивают; инструменты фигур подсвечивают квадрант 0.5×0.5 и точку
полуклеточного снапа.

## Текстуры

- Манифест: `frontend/public/sprites/manifest.json` (v2):
  `tileTextures: { tile: { path, size, pool? } }`, `objectTextures: { imageId: { path } }`.
- Валидатор и загрузчик: `render/sprites/manifest.ts`, `loader.ts`; хук
  `hooks/useTextureAtlas.ts`. При любой ошибке манифеста или отсутствии файла —
  fallback на цвета, без падения.
- Тайлы тайлятся шагом `size` px (привязано к миру, под сеткой); объекты и двери
  растягиваются на footprint (поверх сетки). Резолв: `imageId` экземпляра →
  `objectTextures[imageId]` → цвет.
- Подробности, схема манифеста и инструкция «как добавить вид» —
  `frontend/src/editor/render/sprites/README.md`; генерация картинок —
  `docs/texture-generation-guide.md`.

## Сохранение и загрузка

`model/io.ts`: `serializeMap(model) → string`, `deserializeMap(json) → MapModel`,
`MapLoadError` — при невалидном JSON/схеме или `version !== 7`. Полигоны — массивы
пар `[x, y]`. `texts` валидируется (`parseTexts`): id непустой и уникальный,
конечные `x`/`y` в границах, `content` по `isValidTextContent`, `style` — полный
объект с валидными `fontSize`/`fontFamily`/флагами/`align`. UI: панель «Файл» →
`MapFileActions` (Save / Load / Export PNG).

## Экспорт

- **PNG** (`tools/pngExport.ts`, кнопка в UI): `exportMapToPng(model, cellSize, textures?)`
  использует тот же `renderMap`. Лимиты: `MAX_EXPORT_SIDE = 16384`,
  `MAX_EXPORT_AREA = 67_108_864` px (≈256 МБ RGBA); `fitExportCellSize` снижает
  масштаб 64→32→16→8, минимум `MIN_EXPORT_CELL_SIZE = 8`. Если не влезает —
  `RangeError` → статус `exportTooLarge`; прочие ошибки → `exportFailed`.
  Статусы: `saved`, `loaded`, `invalid`, `exported`, `exportFailed`, `exportTooLarge`.
- **SVG/PDF** (`print/`, из UI убрано на этапе 21, код поддерживается):
  `buildSvg(model, { includeLight })` — чистый сериализатор (детерминизм байт в
  байт), `exportMapToPdf` — многостраничный растр через `renderMap` + jsPDF
  (динамический `import()`). В SVG надписи идут последним слоем: `<text>` с
  чёрной заливкой и белой обводкой (`paint-order="stroke"`, miter), подчёркивание —
  `<line>` (белая подложка + чёрная линия), XML-экранирование содержимого.
  Подробности — `frontend/src/editor/print/README.md`.
- **Генератор** (`generator/`, из UI убран на этапе 21, код поддерживается):
  `generateDungeon` / `generateCaves` — чистые функции `(params, rng) → TileGrid`,
  детерминированный `mulberry32`; адаптер в регионы — `tools/generatorAdapter.ts`.
  Подробности — `frontend/src/generator/README.md`.

## UI-оболочка

- Рейл разделов (`ToolRail`): `landscape` (Ландшафт), `objects` (Объекты),
  `file` (Файл). Панель — `SectionPanel`, содержимое — `ToolParams`
  (параметры активного инструмента и выделенной сущности), `ObjectPalette`,
  `MapFileActions`.
- Нижняя плашка (`BottomBar`): курсор, панорама, прямоугольник, многогранник,
  лестница, дверь, текст («Т»).
- Надписи: инструмент «Текст» (`useTextTool`) ставит надпись с плейсхолдером
  `DEFAULT_TEXT_CONTENT_PLACEHOLDER` и стилем инструмента, затем `EditorPage`
  переключает на «Курсор» и выделяет её. `SelectedEntity` включает
  `{ type: 'text'; id }`; `useCursorTool` выбирает/перетаскивает (одна команда
  `moveText` на жест) и удаляет (`Delete`/`Backspace`). Правка содержимого и
  стиля — во всплывающей панели `TextPopup` над надписью (черновик содержимого
  коммитится на blur/`Ctrl+Enter`, `Esc` отменяет; стиль — общий
  `TextStyleControls`) и в боковой панели `ToolParams`; правка стиля выделенной
  надписи запоминается как стиль для новых.
- Горячие клавиши (`hooks/useEditorHotkeys.ts`, по `event.code`, в полях ввода
  не работают): `Ctrl+Z` undo, `Ctrl+Shift+Z` / `Ctrl+Y` redo, `Esc`/`V` курсор,
  `B` прямоугольник, `P` многогранник, `E` ластик, `D` дверь, `T` текст,
  `R` поворот выделенного объекта на +90°, `1`–`9` выбор вида объекта.
- Пользовательские сценарии — в `docs/user-guide.md`.

## Ключевые константы

| Константа | Значение | Где |
|-----------|----------|-----|
| `DEFAULT_MAP_WIDTH` / `DEFAULT_MAP_HEIGHT` | 200 / 200 | `config/map.config.ts` |
| `MAX_MAP_SIZE` | 1000 | `config/map.config.ts` |
| `DEFAULT_CELL_SIZE` | 64 | `config/map.config.ts` |
| `MAX_MAP_DIMENSION` | 300 | `shared/tiles.ts` (лимит генераторов) |
| `HISTORY_LIMIT` | 50 | `store/EditorStore.ts` |
| `DEFAULT_WALL_THICKNESS` | 0.167 | `model/wallSegments.ts` |
| `DOOR_THICKNESS_FRACTION` | 0.18 | `model/doors.ts` |
| `MIN_OBJECT_SCALE` | 0.25 | `model/selection.ts` |
| `MIN_LIGHT_RADIUS` / `MAX_LIGHT_RADIUS` | 1 / 30 | `model/lights.ts` |
| `MIN_POLYGON_VERTICES` / `MAX_POLYGON_VERTICES` | 3 / 12 | `components/ToolParams.tsx` |
| `MAX_EXPORT_SIDE` / `MAX_EXPORT_AREA` | 16384 / 67 108 864 px | `tools/pngExport.ts` |
| `DEFAULT_TEXT_FONT_SIZE` / `MIN_TEXT_FONT_SIZE` / `MAX_TEXT_FONT_SIZE` | 24 / 8 / 128 | `model/text.ts` |
| `MAX_TEXT_LENGTH` | 200 | `model/text.ts` |
| `TEXT_LINE_HEIGHT` / `TEXT_CHAR_WIDTH_RATIO` | 1.25 / 0.6 | `model/text.ts` |
| `TEXT_OUTLINE_WIDTH_RATIO` / `TEXT_UNDERLINE_WIDTH_RATIO` / `TEXT_UNDERLINE_OFFSET_RATIO` | 0.16 / 0.08 / 0.42 | `render/renderMap.ts` |
| `MAP_VERSION` | 7 | `model/types.ts` |

## Сборка и деплой

- `frontend/`: `npm run build` → `tsc -b && vite build` → `dist/`.
- GitHub Pages: `.github/workflows/deploy-pages.yml` — на push в `main`:
  `npm ci`, `npm run test:ci`, `npm run build` (с `BASE_PATH=/dungeon-halls/`),
  публикация `frontend/dist`.

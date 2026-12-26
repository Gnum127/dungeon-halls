# Чертоги подземелий (dungeon-halls)

Веб-редактор батлмапов для D&D и других НРИ: построение помещений фигурами,
процедурная генерация локаций и ручная доработка. Личный проект: локальный
запуск без бэкенда, публикация — GitHub Pages (`.github/workflows/deploy-pages.yml`).

## Статус

**Все запланированные этапы (0–37) завершены, открытых задач нет** — новые
задачи ставит автор. Условный этап 7 («Если понадобится сервер») не начинался
и вынесен в идеи. Сводка этапов — [docs/roadmap.md](docs/roadmap.md), идеи —
[docs/backlog.md](docs/backlog.md), полная история и спецификации —
`docs/archive/` (в обычной работе не читать).

## Стек

| Слой     | Технология |
|----------|------------|
| Frontend | React 19 + TypeScript (strict), сборщик Vite |
| Стили    | CSS Modules (`*.module.css`) |
| Canvas   | HTML5 Canvas 2D (`renderMap`); печать SVG/PDF — код есть, из UI скрыта |
| i18n     | react-i18next, RU + EN (`src/app/i18n/locales/`) |
| Тесты    | vitest + React Testing Library + jsdom |
| Линт     | oxlint (`.oxlintrc.json`) + Prettier |
| Backend  | Нет. `backend/` — заглушка под будущий FastAPI, не трогать без задачи |
| Данные   | Проекты карт — JSON-файлы (v7); настройки UI — localStorage |

## Структура

```
frontend/src/
  app/        оболочка, переключатель языка, i18n (ru.json, en.json)
  config/     map.config.ts — размеры карты и лимиты
  editor/
    model/    MapModel v7 и чистые модули: regions, wallSegments, doors, doorCatalog,
              stairs, lights, objects, text, autoWalls, coverage, snap, selection, commands, io
    store/    EditorStore — состояние + undo/redo (HISTORY_LIMIT)
    hooks/    canvas-взаимодействие: useCursorTool, useRectRegionTool, …, useTextTool, useEditorHotkeys
    tools/    чистые хелперы инструментов: regions, regionCommit, objects, pngExport,
              doorHitTest/doorPlacement, stairsHitTest/stairsPlacement, textHitTest,
              editorTool, generatorAdapter
    render/   renderMap, слои и подсветка, colors, viewport, geometry, sprites/ (атлас текстур)
    print/    SVG/PDF-экспорт (скрыт из UI) + README.md
    components/ UI-панели: EditorPage, CanvasView, ToolRail, BottomBar, ToolParams,
                TextStyleControls, TextPopup, …
    dom/      isEditableTarget
  generator/  данжи и пещеры (скрыты из UI) + README.md
  shared/     tiles, point, id, random + README.md
frontend/public/sprites/  manifest.json + tiles/ + objects/
backend/      заглушка (README.md)
docs/         актуальные документы; docs/archive/ — история
.opencode/    скилл dev-workflow и агент reviewer
```

## Команды

Все команды выполнять в `frontend/`:

```powershell
npm run dev        # dev-сервер (http://localhost:5173)
npm test           # тесты vitest (watch)
npm run test:ci    # тесты один прогон
npm run lint       # oxlint
npm run format     # Prettier (записывает файлы)
npm run build      # production-сборка в dist/ (включает проверку типов tsc)
```

## Карта документации

| Документ | Что внутри | Когда читать |
|----------|------------|--------------|
| [docs/architecture.md](docs/architecture.md) | актуальное устройство: модель v7, команды, модули, рендер, экспорт, константы | перед изменением кода |
| [docs/frontend-guidelines.md](docs/frontend-guidelines.md) | обязательные паттерны и запреты | перед любой работой с `frontend/` |
| [docs/quality-checklist.md](docs/quality-checklist.md) | чек-лист проверки изменений | перед завершением задачи |
| [docs/workflow.md](docs/workflow.md) | ветки, порядок проверок, ревью, поддержка документации | в начале и в конце задачи |
| [docs/user-guide.md](docs/user-guide.md) | как пользоваться редактором: инструменты, хоткеи, файлы | при вопросах о поведении UI |
| [docs/roadmap.md](docs/roadmap.md) | краткая сводка этапов 0–37 | для ориентации |
| [docs/backlog.md](docs/backlog.md) | идеи без плана | если нужна новая задача |
| [docs/texture-generation-guide.md](docs/texture-generation-guide.md) | генерация текстур | при работе с ассетами |
| `frontend/src/**/README.md` | детали подсистем: `render/sprites`, `print`, `generator`, `shared` | при работе с подсистемой |
| `docs/archive/` | полная история этапов и спецификации 19–36 | только по необходимости |

## Порядок работы в новой сессии

1. Прочитай только этот файл.
2. Открой по карте нужный документ (для правок кода — `architecture.md` и `frontend-guidelines.md`).
3. Не читай `docs/archive/` и под-README без необходимости.
4. Перед завершением — `docs/quality-checklist.md` и `docs/workflow.md`.
5. Изменил поведение или структуру — обнови соответствующий актуальный документ
   (правила — в `docs/workflow.md`).

## Архитектурные правила (всегда)

- `frontend/` и `backend/` строго изолированы: `frontend/` — самодостаточное SPA,
  `backend/` — отдельный сервис, который не создаётся и не меняется без явной
  задачи; общих типов и утилит нет, будущая связь — только HTTP API.
- Модель данных — векторная **MapModel v7**: регионы покрытия (`TerrainRegion[]`),
  стены (`WallSegment[]`), двери (`Door[]` — проём `a`–`b` + `imageId`), лестницы
  (`StairsPolygon[]`), объекты (`MapObject[]`), текстовые надписи (`MapText[]` —
  float-якорь, содержимое и стиль), свет (`MapLight[]`). Никаких клеточных
  массивов (`tiles: Uint8Array`) и рёбер (`WallEdge` N/E/S/W).
- Модель не зависит от React/DOM/Canvas; изменения — только командами
  `applyCommand(model, cmd)` (иммутабельно); рендер — чистая функция `renderMap`.
- Сетка только квадратная; объекты размещаются свободно (float-координаты).
  Гексагональная сетка и UVTT-экспорт удалены.
- Границы карты — константы в `src/config/map.config.ts`.
- TypeScript strict, `any` и `enum` запрещены; функциональные компоненты;
  CSS Modules; тексты интерфейса только через i18n (ru + en).
- Подробности и запреты — в `docs/frontend-guidelines.md` и `docs/architecture.md`.

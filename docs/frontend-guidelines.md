# Гайдлайны фронтенда — Чертоги подземелий

Обязательные правила для кода `frontend/`. Устройство кода — в
[architecture.md](architecture.md). Если правило мешает задаче — не нарушай
молча, а обсуди и обнови этот файл.

## Слои и зависимости

```
src/
  app/        композиция: провайдеры, оболочка, глобальные стили, i18n
  config/     константы (размеры карты, лимиты)
  editor/     фича «редактор карты»
    model/    MapModel v7, сущности, команды, IO — без React/DOM/Canvas
    store/    EditorStore, useEditor
    hooks/    хуки canvas-взаимодействия
    tools/    чистые хелперы инструментов и экспорта
    render/   renderMap, слои, цвета, viewport, sprites/
    print/    SVG/PDF
    components/ UI-панели
    dom/      DOM-утилиты (isEditableTarget)
  generator/  генератор локаций
  shared/     общие константы и утилиты (tiles, point, id, random)
```

- Зависимости только вниз: `app → editor/generator → shared`. `config/`
  импортируется откуда угодно.
- Исключение — `EditorPage` (composition root): может импортировать
  `@/generator` только через его `index.ts`. Обратное направление запрещено.
- Публичный API фичи — её `index.ts`; межпапочные импорты — через алиас `@/`,
  относительные пути — внутри одной фичи/папки.

## Однонаправленный поток редактора

`событие canvas → команда → новая модель → перерисовка`

1. **Модель** — чистые типы без React/DOM/Canvas (`model/types.ts` и модули
   сущностей). Подробно — в `architecture.md`.
2. **Изменения только командами**: `applyCommand(model, cmd): MapModel`.
   Иммутабельность обязательна: верхнеуровневый объект всегда новый, массивы
   копируются при записи; no-op не пишет историю.
3. **Undo/redo** — только через `EditorStore` (стек версий, `HISTORY_LIMIT`).
   Отдельная логика отмены запрещена.
4. **Хранилище вне React**: `getModel()/subscribe()/dispatch()`; компоненты
   подключаются через `useEditor` (`useSyncExternalStore`). Модель не хранить
   в `useState`.
5. **Рендер** — чистая функция `renderMap(ctx, model, viewport, textures?, options?)`,
   модель не мутирует. Слои и порядок — в `architecture.md`.
6. **React владеет панелями UI, но не содержимым canvas.**

## Компоненты и хуки

- Функциональные компоненты; props — `interface XxxProps`.
- Логика — в кастомных хуках `useXxx`; компоненты тонкие.
- Данные вниз, события вверх (`onXxx`). Бизнес-логики и fetch в JSX нет.
- Прямой DOM-доступ запрещён, кроме `ref` на canvas.
- `useEffect` — только синхронизация с внешним миром (canvas, localStorage,
  события окна), не для вычисления данных.
- Производные данные — чистые функции-селекторы `selectXxx(model)`.
- Pointer-инструменты возвращают `handlers`, объединяются через
  `mergePointerHandlers()` (не спредить два набора подряд — второй затрёт первый).
- Чтение `ref.current` — только в обработчиках/эффектах; «latest ref»
  обновляется через `useEffect`, не в рендере.

## Данные и сериализация

- Модель сериализуется в JSON как есть (MapModel v7).
- Загрузка — строгая валидация схемы v7; версия ≠ 7 → `MapLoadError`.
- Миграции старых форматов не поддерживаются (релиза не было).
- Полигоны — `number[][]` (пары `[x, y]`). Чтение/запись — только `model/io.ts`.

## Текстуры и псевдорандом

- Пути к картинкам — только из `public/sprites/manifest.json`; ключ
  `objectTextures` — `imageId` варианта (`variants` вида или `DOOR_CATALOG`).
- Тайлинг: шаг `size` px; при наличии `pool` вариант выбирается детерминированно
  по индексу текстурной плитки (`hashFromCoords` / `pickIndexFromCoords` из
  `shared/random.ts`), без хранения в модели.
- Fallback: нет текстуры → цвет (`TILE_COLORS`, `OBJECT_COLORS`, `DOOR_FILL_COLOR`).
- Детали — `editor/render/sprites/README.md`.

## Авто-стены

- Чекбокс «Авто-стены» в `ToolParams` (по умолчанию включён, персист в localStorage).
- Покрытие — painter-order по `zOrder`; `empty` вычитает («верхний побеждает»).
- Один `WallSegment` на замкнутый контур; вложенные контуры — отдельные сегменты;
  ручные стены сохраняются (`replaceWallLayer`).
- Регион и стены коммитятся одной составной командой `addRegionWithWalls`.

## Текст на карте (этап 37)

- Модель: `MapText { id, x, y, content, style }`; валидаторы/границы — только в
  `model/text.ts`, команды — `addText`/`moveText`/`setTextContent`/`setTextStyle`/
  `removeText`; якорь в границах карты, `content` ≤ 200 после trim, id уникален.
- Стиль `TextStyle` — системные стеки `TEXT_FONT_STACKS` (`sans`/`serif`/`mono`,
  без внешних шрифтов и зависимостей), `fontSize` — целое 8…128 (экранные px при
  клетке 64), `align`, `bold`/`italic`/`underline`.
- Рендер: надписи поверх всех слоёв (после света); сначала белая обводка-контур
  глифов (`strokeText`), затем чёрная заливка (`fillText`); фоновой плашки нет;
  подчёркивание рисуется вручную по `measureText`; цвета — `TEXT_FILL_COLOR`/
  `TEXT_OUTLINE_COLOR` из `render/colors.ts`. Canvas и SVG-печать следуют одной
  геометрии (`splitTextLines`, `TEXT_LINE_HEIGHT`, `textWorldFontSize`).
- UI: стиль новой надписи — в инструменте `text` (`ToolParams` → `TextStyleControls`),
  выделенной — в `ToolParams` и во всплывающей `TextPopup` над надписью (общий
  компонент `TextStyleControls`). Правки из `TextPopup` идут через колбэки
  `CanvasView` в `EditorPage` (`changeSelectedTextContent`, `changeTextStyle`), без
  `store.dispatch` в JSX; стиль, изменённый у выделенной надписи (в том числе из
  попапа), запоминается как стиль для новых. `TextStyleControls` — `key` по id
  текста и строковый черновик размера шрифта, чтобы промежуточный ввод не
  откатывался контролируемым полем. Inline-стили `TextPopup` допустимы только для
  динамики позиционирования над canvas (кламп по краям вьюпорта); черновики
  содержимого и размера синхронизируются без `useEffect` с setState (сброс во
  время рендера по смене пропа).

## Тема оформления

- UI-токены — в `src/index.css` (`:root`): `--bg`, `--surface`, `--border`,
  `--text`, `--text-muted`, `--accent`; хардкод палитры в CSS Modules запрещён.
- Цвета холста и печати — только в `editor/render/colors.ts`; при смене темы
  синхронизировать фон холста, `empty` и контрастные оверлеи. Инвариант
  защищён тестом `render/colors.test.ts`.

## Запреты

- `any`, `enum` (только union-типы / `as const`), классовые компоненты.
- Русский текст в JSX вне `ru.json`; ключи добавлять сразу в `ru.json` и `en.json`.
- Inline-стили, кроме динамики canvas (координаты, размеры, позиция всплывающей панели) и data-driven значений палитры.
- Внешние шрифты/иконочные зависимости для текста — только системные стеки.
- Взаимные импорты фич, импорт мимо публичного `index.ts`.
- Возврат удалённого: `gridType`/гексы, `WallEdge`/`WallSide`, клеточные тайлы
  в модели, UVTT, `openAngle` у двери, `element-images`/`defaultImage`/`imagePool`.

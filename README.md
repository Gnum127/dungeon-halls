# Чертоги подземелий (dungeon-halls)

Веб-редактор батлмапов для D&D и других НРИ: построение помещений фигурами
(прямоугольник, правильный многогранник) с автоматическими стенами, расстановка
объектов, двери и лестницы, ручная доработка. Генератор локаций (данжи и пещеры)
сохранён в коде, но скрыт из интерфейса.

## Быстрый старт

Требуется Node.js LTS (в CI используется Node 22).

```powershell
cd frontend
npm install
npm run dev
```

Dev-сервер: http://localhost:5173

## Команды (выполнять в `frontend/`)

| Команда | Назначение |
|---------|------------|
| `npm run dev` | dev-сервер |
| `npm run test:ci` | тесты, один прогон |
| `npm test` | тесты в watch-режиме |
| `npm run lint` | oxlint |
| `npm run format` | Prettier (записывает файлы) |
| `npm run build` | production-сборка в `dist/` + проверка типов |

## Возможности

- Векторная модель карты (JSON v7): регионы покрытия, авто-стены, двери-проёмы,
  лестницы, объекты, текстовые надписи, свет.
- Инструменты: прямоугольник, многогранник, ластик, дверь, лестница, текст,
  курсор (перемещение, плавный ресайз, свободный поворот).
- Текстурный рендер (бесшовные тайлы и спрайты объектов), экспорт PNG,
  сохранение и загрузка JSON.
- Светлая тема, языки RU / EN.

Подробнее — [docs/user-guide.md](docs/user-guide.md).

## Документация

- [AGENTS.md](AGENTS.md) — точка входа: стек, структура, команды, карта документации
- [docs/README.md](docs/README.md) — индекс документации
- [docs/architecture.md](docs/architecture.md) — как устроен код сейчас
- [docs/frontend-guidelines.md](docs/frontend-guidelines.md) — паттерны и запреты
- [docs/quality-checklist.md](docs/quality-checklist.md) — чек-лист проверки изменений
- [docs/workflow.md](docs/workflow.md) — ветки, ревью, Definition of Done
- [docs/user-guide.md](docs/user-guide.md) — руководство пользователя
- [docs/roadmap.md](docs/roadmap.md) — сводка этапов 0–37 (все завершены)
- [docs/backlog.md](docs/backlog.md) — идеи без плана
- [docs/archive/](docs/archive/) — история этапов и спецификации

## Статус

Все запланированные этапы (0–37) завершены; открытых задач нет (условный этап 7
«сервер» не начинался). Публикация — GitHub Pages через
`.github/workflows/deploy-pages.yml` (на push в `main`: тесты, сборка, деплой).

## Структура репозитория

- `frontend/` — SPA (React + TypeScript + Vite); весь рантайм
- `backend/` — заглушка под будущий FastAPI
- `docs/` — документация; `docs/archive/` — архив
- `.opencode/` — скилл и агент-ревьюер для opencode

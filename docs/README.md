# Документация — Чертоги подземелий

Точка входа для новой сессии — корневой [AGENTS.md](../AGENTS.md): там стек,
структура, команды и карта документов. Этот файл — расширенный индекс.

## Актуальные документы

| Документ | Назначение |
|----------|------------|
| [architecture.md](architecture.md) | Как устроен код сейчас: модель v6, команды, модули, поток данных, рендер, снап, текстуры, IO, экспорт, UI, ключевые константы |
| [frontend-guidelines.md](frontend-guidelines.md) | Обязательные паттерны и запреты для кода `frontend/` |
| [quality-checklist.md](quality-checklist.md) | Что проверить перед завершением задачи (по типам изменений) |
| [workflow.md](workflow.md) | Git-процесс, порядок проверок, цикл ревью, Definition of Done, поддержка документации |
| [user-guide.md](user-guide.md) | Как пользоваться редактором: разделы, инструменты, хоткеи, сохранение и экспорт |
| [roadmap.md](roadmap.md) | Краткая сводка этапов 0–36 (завершены; этап 7 «сервер» не начинался) |
| [backlog.md](backlog.md) | Идеи без плана |
| [texture-generation-guide.md](texture-generation-guide.md) | Инструкция по генерации текстур для агента-генератора |

Документы подсистем (лежат рядом с кодом):

- [frontend/src/editor/render/sprites/README.md](../frontend/src/editor/render/sprites/README.md) — текстуры и манифест
- [frontend/src/editor/print/README.md](../frontend/src/editor/print/README.md) — печать SVG/PDF
- [frontend/src/generator/README.md](../frontend/src/generator/README.md) — алгоритмы генерации
- [frontend/src/shared/README.md](../frontend/src/shared/README.md) — общие утилиты

## Архив (история)

Не нужен для обычной работы; открывать только для справки «почему так
сделано» или при разборе старых решений.

- [archive/roadmap-history.md](archive/roadmap-history.md) — полный план этапов 0–36 с отметками и заметками
- [archive/spec-stages-19-24.md](archive/spec-stages-19-24.md) — спецификация этапов 19–24
- [archive/spec-stages-25-30.md](archive/spec-stages-25-30.md) — спецификация этапов 25–30
- [archive/spec-stages-31-36.md](archive/spec-stages-31-36.md) — спецификация этапов 31–36

## Правила поддержки документации

- Актуальное состояние описывает **только** `architecture.md` (и под-README подсистем).
- Историю не переписываем: завершённые этапы и спецификации остаются в `archive/`.
- `roadmap.md` — сводка; после нового этапа добавьте строку в таблицу и при
  необходимости секцию в `archive/roadmap-history.md`.
- Если правило перестало действовать — удалите его, а не оставляйте с пометкой
  «устарело».

# Структура БД lab7

```mermaid
erDiagram
  GENRES ||--o{ BOOKS : "содержит"
  GENRES {
    integer id PK
    varchar name UK
  }
  BOOKS {
    integer id PK
    varchar title
    varchar author
    integer genre_id FK
    varchar status
    integer pages
    integer pages_read
    timestamptz created_at
  }
  SCHEMA_MIGRATIONS {
    text version PK
    timestamptz applied_at
  }
```

`books.genre_id → genres.id` — связь один ко многим. Ограничения CHECK контролируют количество и прогресс чтения, статус; UNIQUE запрещает повтор названия жанра. Все пользовательские данные передаются в SQL через параметры.

Миграции: 001_schema.sql создаёт таблицы; 002_seed.sql заполняет демонстрационными данными. Таблица schema_migrations фиксирует исполненные SQL-файлы. Миграции работают в транзакции с advisory lock и не повторяются при следующем запуске. Данные хранятся в именованном томе Docker.

API: GET /api/genres, GET /api/books (q/status/genre), GET /api/stats, POST /api/books, PUT /api/books/:id, DELETE /api/books/:id.

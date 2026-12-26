# Design

## Context

Greenfield app. Stack, layout and conventions come from the `coding-standards` skill.

## Goals / Non-Goals

**Goals:** a small structure later tickets can extend.
**Non-Goals:** generic frameworks or unused options.

## Decisions

- **Validation order:** JSON object (400), todo then subtask exists (404), fields in spec order (400), business rules (409). Then write.
- **Ids:** `INTEGER PRIMARY KEY AUTOINCREMENT`, returned as strings. Ids are never reused and give creation order. Accept only `^[1-9]\d{0,14}$`; anything else is not found.
- **Category uniqueness:** store `name_key` (trimmed, lower-cased in JavaScript) with a unique index. SQLite `NOCASE` handles only English letters.
- **Foreign keys:** `todos.category_id` restricts deletion; `subtasks.todo_id` cascades. Index both. Services check rules first so callers get the listed messages.
- **Transactions:** each subtask write and its parent `updated_at` commit together.
- **Timestamps:** drop milliseconds from `now().toISOString()`.
- **Body parsing:** replace Fastify's parsers with one catch-all string parser. Parse JSON in shared validation, so DELETE accepts an empty body. Map Fastify body errors to `Invalid request body`, and malformed URLs to 404 `Not found`.
- **Title rule:** one shared function for todos and subtasks, counting code points.
- **Storage:** `DB_FILE` defaults to `projects/todo-app/data/todo.db`, resolved from the source file, not the working directory. Create the folder if missing. `PORT` defaults to 8080.

## Migration

Migration 1 creates the three tables and indexes and sets `user_version` to 1. No existing data.

## Risks / Trade-offs

- [`node:sqlite` may print an experimental warning] → Harmless; do not suppress all warnings.
- [Two changes in one second share a timestamp] → Order by id, never by time.

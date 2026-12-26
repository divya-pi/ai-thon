# Design

## Context

The list route loads every todo and subtask. Rows have an increasing `id`, which is the true creation order.

## Goals / Non-Goals

**Goals:** filter, sort, count and page in SQL, with few queries per request.
**Non-Goals:** full-text search, cursor paging.

## Decisions

- **Validation:** a new `src/todos/query.ts` turns the raw query into typed options, checking `status`, `priority`, `overdue`, `sort`, `order`, `page`, `limit` in that order before any SQL. `search` and `categoryId` never fail. Fastify gives an array for repeated parameters: take its last item for these two, and reject it for the rest.
- **Category:** use `parseId`. When it returns null, return an empty page without querying.
- **SQL:** build `WHERE` from fixed fragments with bound values, shared by the count and page queries. Cache prepared statements by SQL text; the number of combinations is small and fixed.
- **Search:** register a deterministic SQL function that lower-cases in JavaScript, because `LIKE` folds only English letters. Match with `instr`, which has no wildcards to escape. A stored search column was rejected: it needs a backfill and extra writes.
- **Overdue:** `due_date` before the UTC date from the injected `now()`, and status not `DONE`.
- **Sort, from a fixed map:** `createdAt` uses `id` in the requested direction. `dueDate` uses `due_date IS NULL`, then `due_date`, then `id ASC`. `priority` uses a `CASE` rank, then `id ASC`.
- **Subtasks:** one query for the ids on the page, replacing `listAll`.

## Migration

Migration 2 adds indexes on `status`, `priority` and `due_date`. No data changes.

## Risks / Trade-offs

- [Search scans the rows left by other filters] → Acceptable for this app's size.
- [Callers expecting every todo now get 20] → Required by the ticket; marked breaking.

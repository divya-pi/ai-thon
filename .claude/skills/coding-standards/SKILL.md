---
name: coding-standards
description: Stack, folder layout, API conventions, and the start, check and test commands for the app in projects/todo-app. Use before writing, testing or reviewing any code under projects/.
---

# Coding standards

## Stack
TypeScript run directly by Node (22.20 or newer, no build step), Fastify, built-in `node:sqlite` and `node:test`. Add a dependency only when the spec needs it and Node cannot do the job.

Node strips types without compiling them. Import local files with the `.ts` extension, use `import type` for types, and do not use enums, namespaces or parameter properties.

## Commands
Run from the repo root:

| Purpose | Command |
|---|---|
| Install and start on port 8080 | `npm start --prefix projects/todo-app` |
| Install and run all tests | `npm test --prefix projects/todo-app` |
| Type check | `npm run check --prefix projects/todo-app` |

`start` and `test` must work from a fresh clone, so `prestart` and `pretest` run `npm install`. Commit `package-lock.json`.

The `test` script uses `--test-reporter=./test/reporter.mjs`, which prints only failures and totals. When creating the app, copy it unchanged from `.claude/skills/coding-standards/assets/reporter.mjs`.

## Layout
```
projects/todo-app/
  src/server.ts        # reads PORT and DB_FILE, then listens
  src/app.ts           # buildApp({ db, now }): plugins, routes, error handler
  src/db.ts            # opens SQLite and runs migrations
  src/errors.ts        # AppError(status, message)
  src/<feature>/       # routes.ts (HTTP), service.ts (rules), repository.ts (SQL), validation.ts
  test/<feature>.test.ts
  test/helpers.ts      # builds an app on a fresh in-memory database
  test/smoke.test.ts   # real server, real HTTP
  test/reporter.mjs    # compact test output
```
Routes hold no business rules, and only repositories contain SQL. Split a file when it covers more than one job.

## API conventions
- Every error, including unknown routes and unexpected failures, is `{"error": "<message>"}`. Throw `AppError` and let the one error handler format it. Unexpected errors are logged and return 500 `Internal server error`.
- Validate by hand in `validation.ts`, so messages match the ticket exactly. Do not expose Fastify's own messages.
- Check in this order unless the ticket says otherwise: body is valid JSON and an object (400), resource exists (404), fields in the order the ticket lists them (400), business rules (409).
- A wrong type is invalid and gets that field's error. Never coerce it. Trim titles and names before checking and saving them.
- PATCH changes only the fields sent. `null` clears optional fields and is invalid for the rest. Validate everything before writing anything.
- Unknown body fields and query parameters are ignored. Fields set by the app cannot be set by the caller.
- Dates are `YYYY-MM-DD` and must exist in the calendar. Timestamps are UTC ISO 8601. Get the time from the injected `now()`.
- Ids are strings in JSON. An id in an unexpected format is "not found", not a 500.

## Data
- Use bound parameters for every value. Choose sort columns from a fixed map. Escape `%`, `_` and `\` in LIKE searches.
- Turn on foreign keys. Wrap multi-statement writes in a transaction.
- Change the schema only by appending a numbered migration, tracked with `PRAGMA user_version`. Never edit an old migration. Existing rows must stay valid.
- Give every list a stable order, with creation order as the tie-breaker.

## Performance
- Set `PRAGMA journal_mode = WAL` for file databases, and reuse prepared statements.
- Index foreign keys and the columns that lists filter or sort on. Add indexes in a migration.
- Filter, sort, count and page in SQL, never in JavaScript.
- Load the subtasks for a list in one query, never one query per todo.

## Tests
- Use `app.inject()` on a fresh in-memory database for each test, with a fixed clock where time matters. Tests must not depend on order, the network or today's date.
- Use a temporary file database for restart tests, and delete it afterwards.
- `smoke.test.ts` starts `src/server.ts` as a child process on a free port with a temporary database, calls it with `fetch`, restarts it to prove data is kept, and always stops it.
- Compare whole error bodies and status codes.

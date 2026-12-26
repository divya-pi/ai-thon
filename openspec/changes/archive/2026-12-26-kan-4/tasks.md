# Tasks

## 1. Foundation

- [x] 1.1 Create `projects/todo-app` with `package.json` (start, test, check and their install hooks), `package-lock.json`, `tsconfig.json` and the copied `test/reporter.mjs`; verify `npm run check` passes once 1.3 is done
- [x] 1.2 Add `src/db.ts` with migration 1, foreign keys and WAL; verify a test opens a new and an existing database file
- [x] 1.3 Add `src/errors.ts`, `src/app.ts` (body parsing, error handler, unknown routes), `src/server.ts` and `test/helpers.ts`; verify tests for the `api-service` error and body scenarios pass

## 2. Features

- [x] 2.1 Add category create, list and delete in `src/categories/`; verify tests for the `categories` scenarios that need no todo pass
- [x] 2.2 Add todo create, list, get and delete in `src/todos/`, loading list subtasks in one query; verify tests for the matching `todos` scenarios and the category-in-use scenarios pass
- [x] 2.3 Add subtask create, change and delete in `src/subtasks/`, updating the parent `updatedAt`; verify tests for the `subtasks` scenarios that need no todo PATCH pass
- [x] 2.4 Add todo PATCH with null clearing and the DONE rule; verify tests for the remaining `todos`, `subtasks` and `categories` scenarios pass

## 3. Integration

- [x] 3.1 Add `test/smoke.test.ts` for startup and restart; verify it passes and leaves no process or file behind
- [x] 3.2 Check the README commands from a copy without `node_modules` or `data`, and correct the README if they differ; verify the app answers on port 8080 and all tests pass

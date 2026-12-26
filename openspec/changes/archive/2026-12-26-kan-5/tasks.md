# Tasks

## 1. Data access

- [x] 1.1 Append migration 2 with indexes on `status`, `priority` and `due_date`, and register the lower-case SQL function in `src/db.ts`; verify a test upgrades a version 1 database file and keeps its rows
- [x] 1.2 Load subtasks for a set of todo ids in one query in `src/subtasks/repository.ts`, replacing `listAll`; verify `npm run check --prefix projects/todo-app` passes once 2.2 is done

## 2. List endpoint

- [x] 2.1 Add `src/todos/query.ts` to parse and validate the query parameters; verify tests for the query validation scenarios pass, including the order of errors
- [x] 2.2 Add filtered, sorted, paged and counted queries to `src/todos/repository.ts`, and use them in the service and route with the injected clock for `overdue`; verify tests for the filter, search, overdue, sort and page scenarios pass
- [x] 2.3 Add `page` and `limit` to existing tests that compare the whole `GET /todos` body, changing nothing else in them; verify `npm test --prefix projects/todo-app` passes

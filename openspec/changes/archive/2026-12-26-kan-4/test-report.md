# Test report: KAN-4

Result: **PASS**

| Criterion | Tests | Result |
|---|---|---|
| AC1 Endpoints work as described | 16 tests named `AC1` in `api-service`, `categories`, `todos`, `subtasks` and `smoke` | PASS |
| AC2 Default values | 3 tests named `AC2` in `todos` and `subtasks` | PASS |
| AC3 PATCH changes only sent fields and updates `updatedAt` | 5 tests named `AC3` in `todos` and `subtasks` | PASS |
| AC4 Three business rules | 8 tests named `AC4` in `categories`, `todos` and `subtasks` | PASS |
| AC5 Status codes and exact messages | 20 tests named `AC5` in `api-service`, `categories`, `todos` and `subtasks` | PASS |
| AC6 Data survives a restart | `AC1 AC6` in `smoke`, and manual check 2 | PASS |
| AC7 One command to start and one to test, both in the README | Manual checks 1 and 3 | PASS |
| AC8 Tests cover AC1 to AC5 and pass | Full suite below | PASS |

The smoke test counts for both AC1 and AC6.

## Totals

`npm test --prefix projects/todo-app`: 52 passed, 0 failed, 0 skipped.

`npm run check --prefix projects/todo-app`: no type errors.

## Manual checks

Run in a temporary copy of the tracked and untracked files that Git does not ignore, so without `node_modules`, `data` or `.env`. The change is not committed yet, so this stands in for a fresh clone. The copy was deleted and the server stopped afterwards.

1. `npm start --prefix projects/todo-app` installed the packages and listened on port 8080. `GET http://localhost:8080/todos` returned 200 `{"data":[],"total":0}`.
2. Created a category, a todo using it and a subtask, then restarted the app twice: once after SIGTERM and once after SIGKILL. `GET /categories` and `GET /todos` returned exactly the same bytes each time.
3. Removed `node_modules` and `data`, then ran `npm test --prefix projects/todo-app`: 52 passed, 0 failed, 0 skipped. `README.md` lists both commands (lines 27 and 28).

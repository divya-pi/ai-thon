# Test report: KAN-5

Result: **PASS**

New tests are in `test/todo-list.test.ts` unless another file is named.

| Criterion | Tests | Result |
|---|---|---|
| AC1 Filters work alone and together | 12 tests named `AC1`, and the filtered request in `smoke` | PASS |
| AC2 `status`, `priority` and `search` ignore case | 2 tests named `AC2` | PASS |
| AC3 Priority order | 1 test named `AC3` | PASS |
| AC4 Missing due dates last, ties in creation order | 3 tests named `AC4` | PASS |
| AC5 Pages and totals, page past the end | 5 tests named `AC5` | PASS |
| AC6 Invalid values return 400 with the exact message | 3 tests named `AC6`, and the invalid request in `smoke` | PASS |
| AC7 Unknown `categoryId` | 1 test named `AC7` | PASS |
| AC8 Tests cover AC1 to AC7, and existing tests pass | Full suite below | PASS |

## Also covered

| Item | Tests | Result |
|---|---|---|
| Answer 1: `createdAt` desc is the exact reverse, other ties keep creation order | The two `AC4` tests on `createdAt` and same-second todos, including after a todo is changed | PASS |
| Answer 2: spaces around the search are ignored, blank means no filter | `AC1: search ignores spaces...`, `AC1: a blank search...` | PASS |
| Answer 3: the last repeated `search` or `categoryId` is used | `AC1: a repeated search...`, `AC1: a repeated categoryId...` | PASS |
| Task 1.1: a version 1 file is upgraded with its rows unchanged | `Task 1.1` in `test/db.test.ts` | PASS |
| Subtasks in filtered, sorted and paged lists | `AC5: filtered, sorted and paged lists...` | PASS |

## Totals

`npm test --prefix projects/todo-app`: 80 passed, 0 failed, 0 skipped. 28 are new: 27 in `todo-list` and 1 in `db`.

`npm run check --prefix projects/todo-app`: no type errors.

## Manual checks

1. The version 1 SQL in `test/db.test.ts` is the same as the first migration in the last commit (`git show HEAD:projects/todo-app/src/db.ts`), ignoring white space.
2. In a temporary copy, nine deliberate faults in sorting, overdue, search, repeated values and the migration each made at least one new test fail. The copy was deleted.
3. In the existing tests, the developer changed only the expected `page` and `limit` in whole `GET /todos` bodies (`git diff`).

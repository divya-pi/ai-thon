# Proposal

## Why

Users cannot find what needs attention, because `GET /todos` returns every todo in creation order.

## What Changes

- `GET /todos` accepts optional filters, search, sorting and paging, as listed in `ticket.md`.
- **BREAKING**: the response adds `page` and `limit`, and holds 20 todos unless `limit` is sent. `total` counts matches on all pages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `todos`: the list requirement changes; filter, search, sort, paging and query validation requirements are added

## Impact

`src/todos/`, `src/subtasks/repository.ts`, `src/db.ts` (indexes only) and tests comparing the whole list response. No new dependency.

Out of scope: UI changes, saved filters, filtering by several values at once.

## Assumptions

- Other values (`overdue`, `sort`, `order`) are case-sensitive: AC2 names only three parameters.
- The first invalid parameter, in AC6 order, gives the error: matches body validation.
- An empty or repeated value is invalid for parameters with an AC6 message: it is not one allowed value.
- `page` and `limit` are plain digits without a leading zero, and `page` has at most 15: matches the id rule and keeps numbers exact.
- A malformed `categoryId`, including an empty one, is unknown: the standards treat such ids as not found.
- Search ignores case for non-English letters and matches `%` and `_` literally: matches category names and the standards.
- Search needs the whole text within one field: the ticket says "text found in".
- Unknown parameters are ignored, per the standards.

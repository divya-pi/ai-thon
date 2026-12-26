# Proposal

## Why

The repo has no app. Users need an API to organise work with todos, categories and subtasks.

## What Changes

- New app in `projects/todo-app` with the category, todo and subtask endpoints in `ticket.md`.
- Data survives restarts.
- One command starts the app and one runs its tests.

## Capabilities

### New Capabilities
- `todos`: todo fields, endpoints and completion rule
- `subtasks`: subtask endpoints and rules
- `categories`: category endpoints, uniqueness and deletion rule
- `api-service`: errors, persistence and startup

### Modified Capabilities

None.

## Impact

New code only. Dependencies: Fastify, plus TypeScript and Node types for checking.

Out of scope: UI, login, search, filters, pagination, deployment.

## Assumptions

- Timestamps have whole seconds: matches the ticket example.
- Description and category name have no length limit, and past due dates are valid: the ticket sets no such limits.
- Length counts Unicode characters after trimming: matches what users see.
- A missing or non-text title or name counts as missing: no other message is listed.
- A valid PATCH always updates `updatedAt`, even with no known fields: AC3 has no exception.
- Subtasks of a DONE todo can be renamed or deleted: only adding and reopening are forbidden.
- Bodies are read as JSON whatever their content type; oversized bodies return `Invalid request body`: no other error is listed.
- Unknown routes return 404 `Not found`: the ticket lists no message.

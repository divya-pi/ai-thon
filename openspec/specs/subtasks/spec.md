# subtasks Specification

## Purpose

Lets API users break a todo into smaller steps and keeps those steps consistent with the todo's status.

## Requirements

### Requirement: Add a subtask
`POST /todos/{id}/subtasks` SHALL return 201 and the whole todo with the new subtask `{ id, title, done }` last in `subtasks`. `done` SHALL be optional and default to `false`. Ids SHALL be strings, and the title SHALL be saved trimmed.

#### Scenario: AC1 Add a subtask
- **WHEN** `{"title": " Write slides "}` and then `{"title": "Rehearse", "done": true}` are posted
- **THEN** each response is 201 and the todo, whose `subtasks` end as `Write slides` with `done` `false`, then `Rehearse` with `done` `true`

#### Scenario: AC2 Default done
- **WHEN** a subtask is posted without `done`
- **THEN** its `done` is `false`

### Requirement: Change a subtask
`PATCH /todos/{id}/subtasks/{subtaskId}` SHALL return 200 and the whole todo, changing only `title` or `done` when sent. Subtasks SHALL stay in creation order.

#### Scenario: AC3 Change one field
- **WHEN** `{"done": true}` is sent to the first of two subtasks
- **THEN** the response is 200 and the todo, with that subtask done, its title unchanged, and the order and other subtask unchanged

### Requirement: Delete a subtask
`DELETE /todos/{id}/subtasks/{subtaskId}` SHALL return 204 with no body and delete only that subtask.

#### Scenario: AC1 Delete a subtask
- **WHEN** one of two subtasks is deleted
- **THEN** the response is 204 and the todo keeps the other one

### Requirement: Subtask changes update the todo
Adding, changing or deleting a subtask SHALL set the parent todo's `updatedAt` to the current time. A failed request SHALL NOT change it.

#### Scenario: AC3 Parent updatedAt
- **WHEN** a subtask is added, changed and deleted, each at a later time
- **THEN** the todo's `updatedAt` equals the time of each call and `createdAt` never changes

#### Scenario: AC3 Failed change
- **WHEN** a subtask request returns 400, 404 or 409
- **THEN** the todo, including `updatedAt`, is unchanged

### Requirement: Validate subtask fields
Subtask titles SHALL follow the todo title rules and messages. `done` SHALL be `true` or `false`. The first invalid field, checked in the order `title`, `done`, SHALL return 400.

#### Scenario: AC5 Subtask title missing
- **WHEN** a subtask is posted with `title` absent, null, a number or only spaces, or changed with `title` null, a number or only spaces
- **THEN** the response is 400 `{"error": "Title is required"}`

#### Scenario: AC5 Subtask title length boundary
- **WHEN** titles of 100 and 101 characters are posted or sent in a PATCH
- **THEN** the first succeeds and the second returns 400 `{"error": "Title must be 100 characters or less"}`

#### Scenario: AC5 Invalid done
- **WHEN** `done` is `"yes"`, `1` or null in a POST or PATCH with no other invalid field
- **THEN** the response is 400 `{"error": "Invalid request body"}`

### Requirement: Subtask lookups
Subtask endpoints SHALL return 404 when the todo does not exist, or when the subtask does not exist in that todo. The todo SHALL be checked first.

#### Scenario: AC5 Todo not found
- **WHEN** any subtask endpoint is called with an unknown todo id and a valid body
- **THEN** the response is 404 `{"error": "Todo not found"}`

#### Scenario: AC5 Subtask not found
- **WHEN** PATCH with a valid body, or DELETE, uses a subtask id that is unknown, `abc`, or belongs to another todo
- **THEN** the response is 404 `{"error": "Subtask not found"}` and no subtask changes

### Requirement: DONE todos stay complete
A `DONE` todo SHALL NOT get a new subtask or have a subtask reopened. The request SHALL return 409 and change nothing. Renaming or deleting its subtasks SHALL be allowed.

#### Scenario: AC4 Add to a DONE todo
- **WHEN** a valid subtask with `done` `false` or `true` is posted to a `DONE` todo
- **THEN** the response is 409 `{"error": "Todo is already done"}`

#### Scenario: AC4 Reopen in a DONE todo
- **WHEN** `{"title": "New", "done": false}` is sent to a subtask of a `DONE` todo
- **THEN** the response is 409 `{"error": "Todo is already done"}` and neither title nor `done` changes

#### Scenario: AC4 Move out of DONE first
- **WHEN** the todo is changed to `IN_PROGRESS`, and then a subtask is added and another is reopened
- **THEN** both subtask requests succeed, and setting the todo back to `DONE` returns 409 `{"error": "Complete all subtasks first"}`

#### Scenario: AC4 Allowed changes in a DONE todo
- **WHEN** a subtask of a `DONE` todo is renamed, sent `{"done": true}`, or deleted
- **THEN** the request succeeds and the todo stays `DONE`

#### Scenario: AC4 Invalid field comes before the rule
- **WHEN** a subtask with an empty title is posted to a `DONE` todo
- **THEN** the response is 400 `{"error": "Title is required"}`

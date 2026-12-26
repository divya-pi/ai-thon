# todos Specification

## Purpose

Lets API users create, read, change and delete todos with a status, priority, due date and category.

## Requirements

### Requirement: Create a todo
`POST /todos` SHALL return 201 and the todo with exactly the fields `id`, `title`, `description`, `status`, `priority`, `dueDate`, `categoryId`, `subtasks`, `createdAt` and `updatedAt`. Ids SHALL be strings. Unsent fields SHALL default to `status` `TODO`, `priority` `MEDIUM`, `subtasks` `[]`, and null for `description`, `dueDate` and `categoryId`. The title SHALL be saved trimmed.

#### Scenario: AC1 Create with the ticket example
- **WHEN** `{"title": "Prepare demo", "priority": "HIGH", "dueDate": "2026-12-31"}` is posted at `2026-12-26T05:00:00Z`
- **THEN** the response is 201 with those values, `description` null, `status` `TODO`, `categoryId` null, `subtasks` `[]`, and `createdAt` and `updatedAt` both `2026-12-26T05:00:00Z`

#### Scenario: AC2 Defaults with only a title
- **WHEN** `{"title": "  Buy milk  "}` is posted
- **THEN** the response is 201 with `title` `Buy milk`, `status` `TODO`, `priority` `MEDIUM`, `subtasks` `[]`, and `description`, `dueDate` and `categoryId` null

#### Scenario: AC1 Create with every field
- **WHEN** a todo is posted with a description, `status` `DONE`, `priority` `LOW`, a due date in the past and an existing `categoryId`
- **THEN** the response is 201 with the values sent

#### Scenario: AC2 Null optional fields
- **WHEN** a todo is posted with a valid title and null `description`, `dueDate` and `categoryId`
- **THEN** the response is 201 and all three are null

### Requirement: Caller cannot set app fields or subtasks on a todo
`POST /todos` and `PATCH /todos/{id}` SHALL ignore `subtasks`, `id`, `createdAt`, `updatedAt` and unknown fields, whatever their value.

#### Scenario: AC1 Ignored fields on create
- **WHEN** a valid todo is posted with `subtasks` `[{"title": "A"}]`, `id` `"99"`, `createdAt` `"x"` and an unknown field
- **THEN** the response is 201 with `subtasks` `[]`, app-set `id` and `createdAt`, and no unknown field

#### Scenario: AC1 Subtasks ignored on PATCH
- **WHEN** `{"subtasks": []}` is sent to a todo that has a subtask
- **THEN** the response is 200 and the subtask is still there

### Requirement: Validate todo fields
`POST /todos` and `PATCH /todos/{id}` SHALL return 400 with the listed message for the first invalid field, checked in the order `title`, `description`, `status`, `priority`, `dueDate`, `categoryId`. Values SHALL NOT be converted between types. An invalid request SHALL change nothing.

#### Scenario: AC5 Title missing
- **WHEN** a todo is posted with `title` absent, null, a number, `""` or only spaces
- **THEN** the response is 400 `{"error": "Title is required"}`

#### Scenario: AC5 Title length boundary
- **WHEN** titles of 1, 100 and 101 characters after trimming are posted
- **THEN** the first two return 201 and the last returns 400 `{"error": "Title must be 100 characters or less"}`

#### Scenario: AC5 Invalid description
- **WHEN** `description` is `123`
- **THEN** the response is 400 `{"error": "Invalid request body"}`

#### Scenario: AC5 Invalid status
- **WHEN** `status` is `done`, `""`, `1` or null
- **THEN** the response is 400 `{"error": "Invalid status. Allowed values: TODO, IN_PROGRESS, DONE"}`

#### Scenario: AC5 Invalid priority
- **WHEN** `priority` is `URGENT`, `high` or null
- **THEN** the response is 400 `{"error": "Invalid priority. Allowed values: LOW, MEDIUM, HIGH"}`

#### Scenario: AC5 Invalid due date
- **WHEN** `dueDate` is `31-12-2026`, `2026-02-30`, `2026-12-31T00:00:00Z`, `""` or a number
- **THEN** the response is 400 `{"error": "Invalid due date. Use YYYY-MM-DD"}`

#### Scenario: AC5 Leap day
- **WHEN** `dueDate` is `2028-02-29` and then `2027-02-29`
- **THEN** the first is accepted and the second returns 400 `{"error": "Invalid due date. Use YYYY-MM-DD"}`

#### Scenario: AC5 Unknown category
- **WHEN** `categoryId` is an unknown id, `"abc"` or a number
- **THEN** the response is 400 `{"error": "Category does not exist"}`

#### Scenario: AC5 Several invalid fields
- **WHEN** a todo is posted with an empty title, an invalid status and an unknown category
- **THEN** the response is 400 `{"error": "Title is required"}` and no todo is created

### Requirement: List todos
`GET /todos` SHALL return 200 and `{"data": [...], "total": n}` with every todo, including its subtasks, in the order they were created. `total` SHALL be the number of todos.

#### Scenario: AC1 Empty list
- **WHEN** there are no todos
- **THEN** the response is 200 `{"data": [], "total": 0}`

#### Scenario: AC1 Creation order
- **WHEN** three todos are created in the same second and the first is then changed
- **THEN** `data` holds them in creation order with their subtasks, and `total` is 3

### Requirement: Get a todo
`GET /todos/{id}` SHALL return 200 and the todo, or 404 when it does not exist.

#### Scenario: AC1 Get an existing todo
- **WHEN** an existing todo is requested
- **THEN** the response is 200 and the todo

#### Scenario: AC5 Todo not found
- **WHEN** GET, PATCH with a valid body, or DELETE is sent to `/todos/999` or `/todos/abc` and no such todo exists
- **THEN** the response is 404 `{"error": "Todo not found"}`

### Requirement: Change a todo
`PATCH /todos/{id}` SHALL return 200 and the todo, change only the fields sent, and set `updatedAt` to the current time. Null SHALL clear `description`, `dueDate` or `categoryId`, and SHALL be invalid for the other fields.

#### Scenario: AC3 Only sent fields change
- **WHEN** `{"priority": "LOW"}` is sent to a todo at a later time
- **THEN** the response is 200, `priority` is `LOW`, `updatedAt` is the later time, and every other field is unchanged

#### Scenario: AC3 Null clears optional fields
- **WHEN** `{"description": null, "dueDate": null, "categoryId": null}` is sent
- **THEN** the response is 200 and all three are null

#### Scenario: AC5 Null title
- **WHEN** `{"title": null}` is sent
- **THEN** the response is 400 `{"error": "Title is required"}`

#### Scenario: AC3 Empty object
- **WHEN** `{}` is sent at a later time
- **THEN** the response is 200 and only `updatedAt` changes

#### Scenario: AC5 One invalid field among valid ones
- **WHEN** `{"title": "New", "priority": "URGENT"}` is sent
- **THEN** the response is 400 `{"error": "Invalid priority. Allowed values: LOW, MEDIUM, HIGH"}` and nothing changes, including `updatedAt`

### Requirement: Complete all subtasks before DONE
A todo SHALL NOT be set to `DONE` while any of its subtasks is not done. The request SHALL return 409 and change nothing.

#### Scenario: AC4 Open subtask blocks DONE
- **WHEN** `{"title": "New", "status": "DONE"}` is sent to a todo with one done and one open subtask
- **THEN** the response is 409 `{"error": "Complete all subtasks first"}` and neither title nor status changes

#### Scenario: AC4 DONE allowed
- **WHEN** `{"status": "DONE"}` is sent to a todo with no subtasks, or with every subtask done
- **THEN** the response is 200 and `status` is `DONE`

#### Scenario: AC4 Invalid field comes before the rule
- **WHEN** `{"status": "DONE", "dueDate": "bad"}` is sent to a todo with an open subtask
- **THEN** the response is 400 `{"error": "Invalid due date. Use YYYY-MM-DD"}`

### Requirement: Delete a todo
`DELETE /todos/{id}` SHALL return 204 with no body and delete the todo and its subtasks, whatever its status.

#### Scenario: AC1 Delete with subtasks
- **WHEN** a todo with subtasks is deleted
- **THEN** the response is 204, and later requests for the todo or its subtasks return 404 `{"error": "Todo not found"}`

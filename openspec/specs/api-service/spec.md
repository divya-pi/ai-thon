# api-service Specification

## Purpose

Defines behaviour shared by every endpoint: error format, request body handling, stored data and how the app is started and tested.

## Requirements

### Requirement: One error format
Every error SHALL be JSON in the format `{"error": "<message>"}` with no other fields. Unknown routes SHALL return 404 `Not found`. Unexpected failures SHALL return 500 `Internal server error` without exposing details.

#### Scenario: AC5 Unknown route
- **WHEN** `GET /unknown` or `PUT /todos` is sent
- **THEN** the response is 404 `{"error": "Not found"}`

#### Scenario: AC5 Unexpected failure
- **WHEN** the database fails during a request
- **THEN** the response is 500 `{"error": "Internal server error"}`

### Requirement: Request body must be a JSON object
POST and PATCH SHALL return 400 `Invalid request body` when the body is missing, is not valid JSON, is not an object, or is too large. The body SHALL be read as JSON whatever its content type. This check SHALL come before all others. DELETE SHALL ignore any body.

#### Scenario: AC5 Invalid body
- **WHEN** `{"title":`, an empty body, `[]`, `null` or `"text"` is sent to any POST or PATCH endpoint
- **THEN** the response is 400 `{"error": "Invalid request body"}`

#### Scenario: AC5 Invalid body for an unknown todo
- **WHEN** `{"title":` is sent in a PATCH to `/todos/999`
- **THEN** the response is 400 `{"error": "Invalid request body"}`

#### Scenario: AC5 Unknown todo with an invalid field
- **WHEN** `{"title": ""}` is sent in a PATCH to `/todos/999`
- **THEN** the response is 404 `{"error": "Todo not found"}`

#### Scenario: AC1 DELETE with a JSON content type and no body
- **WHEN** DELETE is sent to an existing todo with `Content-Type: application/json` and an empty body
- **THEN** the response is 204

### Requirement: Data survives restarts
Categories, todos and subtasks SHALL be kept when the app stops and starts again. Storage SHALL need no separate server.

#### Scenario: AC6 Restart
- **WHEN** a category, a todo using it and a subtask are created, and the app is restarted
- **THEN** all three are returned unchanged with the same ids and timestamps

### Requirement: One command to start and one to test
From a fresh clone, one command SHALL install and start the app on port 8080, and one command SHALL install and run the tests. Both SHALL be in the README.

#### Scenario: AC7 Start from a fresh clone
- **WHEN** `npm start --prefix projects/todo-app` is run from the repo root of a fresh clone
- **THEN** the app answers `GET http://localhost:8080/todos` with 200

#### Scenario: AC7 AC8 Test from a fresh clone
- **WHEN** `npm test --prefix projects/todo-app` is run from the repo root of a fresh clone
- **THEN** tests covering AC1 to AC5 run and all pass

#### Scenario: AC7 README commands
- **WHEN** the README is read
- **THEN** it lists both commands

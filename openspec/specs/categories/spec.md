# categories Specification

## Purpose

Lets API users keep a list of uniquely named categories that todos can be grouped under.

## Requirements

### Requirement: Create a category
`POST /categories` SHALL return 201 and the category `{ id, name }`. The id SHALL be a string set by the app, and the name SHALL be saved trimmed with its letter case kept.

#### Scenario: AC1 Create a category
- **WHEN** `{"name": "  Work "}` is posted
- **THEN** the response is 201 with `name` `Work` and a string `id`, and no other fields

#### Scenario: AC5 Category name missing
- **WHEN** `name` is absent, null, a number, `""` or only spaces
- **THEN** the response is 400 `{"error": "Category name is required"}`

### Requirement: Category names are unique
A category name SHALL be unique after trimming, ignoring letter case, including for non-English letters.

#### Scenario: AC5 Duplicate name
- **WHEN** `Work` exists and `Work`, `wORK` or ` work ` is posted
- **THEN** the response is 409 `{"error": "Category already exists"}` and no category is created

#### Scenario: AC5 Duplicate name with accents
- **WHEN** `École` exists and `école` is posted
- **THEN** the response is 409 `{"error": "Category already exists"}`

#### Scenario: AC1 Reuse a deleted name
- **WHEN** an unused category is deleted and its name is posted again
- **THEN** the response is 201

### Requirement: List categories
`GET /categories` SHALL return 200 and `{"data": [...]}` with every category in the order they were created.

#### Scenario: AC1 List categories
- **WHEN** `Work` and then `Home` are created and the list is requested
- **THEN** the response is 200 with `Work` then `Home` in `data`, and no `total`

#### Scenario: AC1 Empty list
- **WHEN** there are no categories
- **THEN** the response is 200 `{"data": []}`

### Requirement: Delete an unused category
`DELETE /categories/{id}` SHALL return 204 with no body. A category used by any todo, whatever the todo's status, SHALL NOT be deleted.

#### Scenario: AC1 Delete an unused category
- **WHEN** a category that no todo uses is deleted
- **THEN** the response is 204 and it is no longer listed

#### Scenario: AC4 Category in use
- **WHEN** a category used by a `DONE` todo is deleted
- **THEN** the response is 409 `{"error": "Category is in use"}` and the category and todo are unchanged

#### Scenario: AC4 Category no longer in use
- **WHEN** the only todo using a category is deleted or has `categoryId` set to null, and the category is then deleted
- **THEN** the response is 204

#### Scenario: AC5 Category not found
- **WHEN** DELETE is sent to `/categories/999` or `/categories/abc` and no such category exists
- **THEN** the response is 404 `{"error": "Category not found"}`

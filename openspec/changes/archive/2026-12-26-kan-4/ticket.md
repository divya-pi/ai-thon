# KAN-4: Create the base Todo API with categories and subtasks

Type: Story
Status: To Do
Priority: High
Labels: aithon, practice

## Description

### USER STORY

As a user, I want to manage todos with categories, priorities, due dates and subtasks so that I can organise my work.

### CONTEXT

The repo has no application code yet. Set up the app from scratch in projects/<app-name>/ using the tech stack chosen by the team.

### TODO FIELDS

- id: unique, set by the app
- title: required, 1 to 100 characters
- description: optional text
- status: TODO, IN_PROGRESS or DONE. Default is TODO
- priority: LOW, MEDIUM or HIGH. Default is MEDIUM
- dueDate: optional, format YYYY-MM-DD
- categoryId: optional, must be an existing category
- subtasks: list of { id, title, done }, empty by default
- createdAt, updatedAt: UTC date and time, set by the app

### CATEGORY FIELDS

- id: unique, set by the app
- name: required, unique, not case-sensitive

### API ENDPOINTS

Categories

- POST /categories: 201 and the category
- GET /categories: 200 and {"data": [...]}
- DELETE /categories/{id}: 204

Todos

- POST /todos: 201 and the todo
- GET /todos: 200 and {"data": [...], "total": n}, in the order they were created
- GET /todos/{id}: 200 and the todo
- PATCH /todos/{id}: 200 and the todo. Changes only the fields sent
- DELETE /todos/{id}: 204, also deletes its subtasks

Subtasks

- POST /todos/{id}/subtasks: 201 and the todo
- PATCH /todos/{id}/subtasks/{subtaskId}: 200 and the todo. Changes title or done
- DELETE /todos/{id}/subtasks/{subtaskId}: 204

### BUSINESS RULES

- A todo cannot be set to DONE while any subtask is not done.
- A DONE todo cannot get a new subtask or have a subtask reopened. It must be moved out of DONE first.
- A category used by any todo cannot be deleted.

### ERROR MESSAGES

Every error uses the format {"error": "<message>"}.

```
400   Title is required
400   Title must be 100 characters or less
400   Invalid status. Allowed values: TODO, IN_PROGRESS, DONE
400   Invalid priority. Allowed values: LOW, MEDIUM, HIGH
400   Invalid due date. Use YYYY-MM-DD
400   Category does not exist      (unknown categoryId on a todo)
400   Category name is required
400   Invalid request body         (body is not valid JSON)
404   Todo not found
404   Subtask not found
404   Category not found
409   Category already exists
409   Category is in use
409   Complete all subtasks first
409   Todo is already done
```

### EXAMPLE

```
POST /todos
{"title": "Prepare demo", "priority": "HIGH", "dueDate": "2026-12-31"}

Response: 201
{
    "id": "1",
    "title": "Prepare demo",
    "description": null,
    "status": "TODO",
    "priority": "HIGH",
    "dueDate": "2026-12-31",
    "categoryId": null,
    "subtasks": [],
    "createdAt": "2026-12-26T05:00:00Z",
    "updatedAt": "2026-12-26T05:00:00Z"
}
```

### ACCEPTANCE CRITERIA

AC1. All category, todo and subtask endpoints work as described.

AC2. Default values are set when fields are not sent.

AC3. PATCH changes only the fields sent and updates updatedAt.

AC4. All three business rules are enforced.

AC5. Every error returns the listed status code and exact message.

AC6. Data is still there after the app restarts.

AC7. From a fresh clone, one command installs and starts the app on port 8080 and one command runs the tests. Both are in the README.

AC8. Automated tests cover AC1 to AC5 and all pass.

### NOTES

- Ids can be numbers or text.
- Use storage that needs no separate server, such as SQLite or a file.
- Titles and names made only of spaces count as empty.
- In PATCH, null clears description, dueDate or categoryId.

### OUT OF SCOPE

UI, login, search, filters, pagination and deployment.

## Comments, oldest first

### 2026-12-26T11:51:42.298+0530

Questions before the spec is written:

1. Can POST /todos accept subtasks?
A. Ignore subtasks in POST /todos and PATCH /todos/{id}. New todos start with an empty list and only the subtask endpoints change it. (recommended)
B. Accept a list of {title, done} on POST /todos and validate each item. Return 409 "Complete all subtasks first" if status is DONE and any item is not done. PATCH still ignores it.
C. Reject the field with 400 "Invalid request body".

2. What error is returned when description or a subtask's done has an invalid value, such as "description": 123 or "done": "yes"?
A. 400 "Invalid request body", which is already in the list. (recommended)
B. New messages: 400 "Invalid description" and 400 "Invalid done value".

3. Can POST /todos/{id}/subtasks accept done?
A. Yes, optional, default false. A DONE todo still returns 409 "Todo is already done" for any new subtask. (recommended)
B. No, ignore it. New subtasks always start as not done.

4. Do subtask changes update the parent todo's updatedAt?
A. Yes, when a subtask is added, changed or deleted. (recommended)
B. Only for PATCH, on the todo or a subtask.
C. No, only PATCH /todos/{id} updates it.

5. Does the 100-character limit apply to subtask titles?
A. Yes, with the same rules and messages as todo titles. (recommended)
B. No. Subtask titles are required but have no maximum length.

### 2026-12-26T11:58:19.589+0530

Answers from the engineer (option A for all five questions):

1. subtasks is ignored in POST /todos and PATCH /todos/{id}. New todos start with an empty list and only the subtask endpoints change it.
2. An invalid value for description or a subtask's done returns 400 "Invalid request body".
3. POST /todos/{id}/subtasks accepts an optional done, default false. A DONE todo still returns 409 "Todo is already done" for any new subtask.
4. Adding, changing or deleting a subtask updates the parent todo's updatedAt.
5. Subtask titles follow the same rules and messages as todo titles, including the 100-character limit.

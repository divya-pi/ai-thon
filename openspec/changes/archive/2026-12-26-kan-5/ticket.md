# KAN-5: Add search, filters, sorting and pagination to the todo list

Type: Story
Status: To Do
Priority: Medium
Labels: aithon, practice

## Description

### USER STORY

As a user, I want to search, filter and sort my todos so that I can quickly find what needs attention.

### CURRENT BEHAVIOUR

GET /todos returns every todo in the order they were created.

### EXPECTED BEHAVIOUR

GET /todos accepts these optional query parameters:

- status: TODO, IN_PROGRESS or DONE
- priority: LOW, MEDIUM or HIGH
- categoryId: todos in that category
- search: text found in the title or description
- overdue: true returns todos with a due date before today (UTC) that are not DONE. false has no effect
- sort: createdAt (default), dueDate or priority
- order: asc (default) or desc
- page: starts at 1, default 1
- limit: 1 to 100, default 20

The response is {"data": [...], "total": n, "page": n, "limit": n}. total is the number of matching todos across all pages.

### EXAMPLE

```
GET /todos?status=TODO&priority=HIGH&sort=dueDate&page=1&limit=10
```

### ACCEPTANCE CRITERIA

AC1. Each filter works alone, and several filters together return only todos that match all of them.

AC2. status, priority and search are not case-sensitive.

AC3. Priority sorts LOW, MEDIUM, HIGH in asc order.

AC4. Todos without a due date come last when sorting by dueDate, in both orders. Ties stay in the order they were created.

AC5. Pages return the right todos and the right total. A page past the end returns an empty list.

AC6. An invalid value returns 400 with one of these messages:

- Invalid status. Allowed values: TODO, IN_PROGRESS, DONE
- Invalid priority. Allowed values: LOW, MEDIUM, HIGH
- Invalid overdue. Allowed values: true, false
- Invalid sort. Allowed values: createdAt, dueDate, priority
- Invalid order. Allowed values: asc, desc
- Invalid page. Use a number from 1
- Invalid limit. Use a number from 1 to 100

AC7. An unknown categoryId returns 200 and an empty list.

AC8. Automated tests cover AC1 to AC7, and all existing tests pass.

### OUT OF SCOPE

UI changes, saved filters and filtering by several values at once.

## Comments, oldest first

### 2026-12-26T13:37:07.390+0530

Questions before the spec is written:

1. How does sort=createdAt&order=desc order todos created in the same second? createdAt has whole seconds, so these todos have equal timestamps. AC4 says "Ties stay in the order they were created", but it is unclear whether that covers createdAt or only dueDate and priority.
A. createdAt desc is the exact reverse of creation order, newest first, even within one second. The AC4 tie rule applies to dueDate and priority. (recommended)
B. Equal createdAt values are ties. Todos from the same second stay oldest first, even in desc.

2. Are spaces around the search text ignored, such as search=%20milk%20 or search=%20?
A. Yes, trim first. Empty or only spaces means no search filter. Spaces inside the text are kept. (recommended)
B. No, match the text exactly as sent, including outer spaces. Only an empty search= has no effect.

3. What happens when search or categoryId is sent more than once, such as search=a&search=b? AC6 has no message for these two.
A. Use the last value sent and return 200. (recommended)
B. Return 400 with new messages, "Invalid search" and "Invalid categoryId".
C. Treat it as matching nothing: 200 and an empty list.

### 2026-12-26T13:38:03.978+0530

Answers from the engineer (option A for all three questions):

1. sort=createdAt&order=desc is the exact reverse of creation order, newest first, even for todos created in the same second. The AC4 tie rule applies to dueDate and priority: ties stay in the order they were created, in both orders.
2. Spaces around the search text are ignored. An empty search or one made only of spaces applies no search filter. Spaces inside the text are kept.
3. When search or categoryId is sent more than once, the last value is used and the response is 200.

# Spec Delta

## MODIFIED Requirements

### Requirement: List todos
`GET /todos` SHALL return 200 and `{"data": [...], "total": n, "page": n, "limit": n}` with one page of the matching todos, including their subtasks. `total` SHALL be the number of matching todos across all pages. Without query parameters, every todo SHALL match, in the order they were created, with `page` 1 and `limit` 20. Unknown query parameters SHALL be ignored.

#### Scenario: AC1 Empty list
- **WHEN** there are no todos
- **THEN** the response is 200 `{"data": [], "total": 0, "page": 1, "limit": 20}`

#### Scenario: AC1 Creation order
- **WHEN** three todos are created in the same second and the first is then changed
- **THEN** `data` holds them in creation order with their subtasks, and `total` is 3

#### Scenario: AC5 Default page size
- **WHEN** 21 todos exist and `GET /todos` is sent
- **THEN** `data` holds the first 20 created, `total` is 21, `page` is 1 and `limit` is 20

#### Scenario: AC1 Unknown parameter
- **WHEN** `GET /todos?colour=red` is sent
- **THEN** the response is the same as for `GET /todos`

## ADDED Requirements

### Requirement: Filter todos
`GET /todos` SHALL accept the optional filters `status`, `priority`, `categoryId`, `search` and `overdue`, and return only todos that match all those sent. `status` and `priority` SHALL NOT be case-sensitive. A `categoryId` that matches no category, whatever its format, SHALL return 200 and an empty list. When `categoryId` is sent more than once, the last value SHALL be used.

#### Scenario: AC1 Each filter alone
- **WHEN** todos differ in status, priority and category, and `status=TODO`, `priority=HIGH` or `categoryId=1` is sent alone
- **THEN** each response holds only the todos with that value, and `total` is their number

#### Scenario: AC1 Filters together
- **WHEN** `status=TODO&priority=HIGH&categoryId=1&search=demo&overdue=true` is sent, and some todos match all five and others only four
- **THEN** only the todos matching all five are returned

#### Scenario: AC2 Letter case of status and priority
- **WHEN** `status=in_progress&priority=High` is sent
- **THEN** the result is the same as for `status=IN_PROGRESS&priority=HIGH`

#### Scenario: AC7 Unknown category
- **WHEN** `categoryId` is `999`, `abc` or empty, and no such category exists
- **THEN** the response is 200 `{"data": [], "total": 0, "page": 1, "limit": 20}`

#### Scenario: AC1 Repeated categoryId
- **WHEN** `categoryId=1&categoryId=2` is sent
- **THEN** the response is 200 with only the todos in category 2

### Requirement: Search todos
`search` SHALL match todos whose title or description contains the text, ignoring letter case, including for non-English letters. Every character SHALL be matched literally. Spaces around the text SHALL be ignored and spaces inside it kept. An empty search, or one made only of spaces, SHALL apply no filter. When `search` is sent more than once, the last value SHALL be used.

#### Scenario: AC1 Title or description
- **WHEN** one todo has `demo` in its title, another in its description, and a third in neither or only in a subtask title, and `search=demo` is sent
- **THEN** only the first two are returned

#### Scenario: AC2 Letter case of search
- **WHEN** a todo is titled `Visit École` and `search=VISIT` or `search=éCOLE` is sent
- **THEN** the todo is returned

#### Scenario: AC1 Special characters
- **WHEN** todos are titled `100% done`, `1000 done`, `a_b` and `axb`, and `search=100%25` or `search=a_b` is sent
- **THEN** only `100% done` or only `a_b` is returned

#### Scenario: AC1 Spaces in search
- **WHEN** todos are titled `Buy milk` and `Buymilk`, and `search=%20buy%20milk%20` is sent
- **THEN** only `Buy milk` is returned

#### Scenario: AC1 Blank search
- **WHEN** `search=` or `search=%20%20` is sent
- **THEN** the response is 200 and no todo is filtered out

#### Scenario: AC1 Repeated search
- **WHEN** `search=milk&search=demo` is sent
- **THEN** the response is 200 with only the todos containing `demo`

### Requirement: Filter overdue todos
`overdue=true` SHALL return only todos with a due date before today (UTC) that are not `DONE`. `overdue=false` SHALL have no effect.

#### Scenario: AC1 Overdue boundary
- **WHEN** the time is `2026-12-26T23:59:59Z`, todos are due `2026-12-25`, `2026-12-26`, `2026-12-27` and never, and `overdue=true` is sent
- **THEN** only the todo due `2026-12-25` is returned

#### Scenario: AC1 New UTC day
- **WHEN** the time becomes `2026-12-27T00:00:00Z` and `overdue=true` is sent
- **THEN** the todo due `2026-12-26` is also returned

#### Scenario: AC1 DONE is not overdue
- **WHEN** a `DONE` and an `IN_PROGRESS` todo have past due dates and `overdue=true` is sent
- **THEN** only the `IN_PROGRESS` todo is returned, and `overdue=true&status=DONE` returns an empty list

#### Scenario: AC1 overdue false
- **WHEN** `overdue=false` is sent
- **THEN** the response is the same as without `overdue`

### Requirement: Sort todos
`sort` SHALL be `createdAt` (default), `dueDate` or `priority`, and `order` SHALL be `asc` (default) or `desc`. `createdAt` in `desc` SHALL be the exact reverse of creation order. Priority SHALL sort `LOW`, `MEDIUM`, `HIGH` in `asc`. Todos without a due date SHALL come last when sorting by `dueDate`, in both orders. Ties in `dueDate` and `priority` SHALL stay in creation order, in both orders.

#### Scenario: AC4 Newest first within one second
- **WHEN** todos A, B and C are created in that order in the same second, and `order=desc` or `sort=createdAt&order=desc` is sent
- **THEN** `data` is C, B, A

#### Scenario: AC3 Priority order
- **WHEN** todos are created with priorities `HIGH`, `LOW`, `MEDIUM`, and `sort=priority` is sent with `asc` and then `desc`
- **THEN** the orders are `LOW`, `MEDIUM`, `HIGH` and then `HIGH`, `MEDIUM`, `LOW`

#### Scenario: AC4 Missing due dates last
- **WHEN** todos are created as A with no due date, B due `2026-12-31`, C due `2026-12-01` and D with no due date, and `sort=dueDate` is sent with `asc` and then `desc`
- **THEN** the orders are C, B, A, D and then B, C, A, D

#### Scenario: AC4 Ties
- **WHEN** todos A and B, created in that order, share a due date and a priority, and are sorted by `dueDate` or `priority` in `asc` or `desc`
- **THEN** A comes before B every time

### Requirement: Page through todos
`page` SHALL start at 1 and default to 1. `limit` SHALL be 1 to 100 and default to 20. The response SHALL hold that page of the filtered and sorted todos, with `page` and `limit` as numbers. A page past the end SHALL return 200 and an empty list with the same `total`.

#### Scenario: AC5 Pages and total
- **WHEN** five todos match and `limit=2` is sent with `page` 1, 2 and 3
- **THEN** the pages hold todos 1 and 2, 3 and 4, and 5, and each has `total` 5 and `limit` 2

#### Scenario: AC5 Page past the end
- **WHEN** five todos match and `page=4&limit=2` or `page=999999999999999&limit=100` is sent
- **THEN** the response is 200 with `data` `[]`, `total` 5, and the `page` and `limit` sent

#### Scenario: AC5 Filter, sort and page together
- **WHEN** `status=TODO&priority=HIGH&sort=dueDate&page=2&limit=1` is sent, two todos match and others do not
- **THEN** `data` holds the match with the later due date, with its subtasks, and `total` is 2

#### Scenario: AC5 Limit boundary
- **WHEN** 101 todos exist and `limit=1` or `limit=100` is sent
- **THEN** the response is 200 with 1 or 100 todos, and `total` is 101

### Requirement: Validate list parameters
`GET /todos` SHALL return 400 with the listed message for the first invalid parameter, checked in the order `status`, `priority`, `overdue`, `sort`, `order`, `page`, `limit`. For these parameters, an empty value or one sent more than once SHALL be invalid. `overdue`, `sort` and `order` SHALL be case-sensitive. `page` and `limit` SHALL be digits only with no leading zero, and `page` SHALL have at most 15 digits.

#### Scenario: AC6 Invalid status
- **WHEN** `status` is `OPEN`, empty, `TODO,DONE`, or sent as `status=TODO&status=DONE`
- **THEN** the response is 400 `{"error": "Invalid status. Allowed values: TODO, IN_PROGRESS, DONE"}`

#### Scenario: AC6 Invalid priority
- **WHEN** `priority` is `URGENT` or empty
- **THEN** the response is 400 `{"error": "Invalid priority. Allowed values: LOW, MEDIUM, HIGH"}`

#### Scenario: AC6 Invalid overdue
- **WHEN** `overdue` is `yes`, `1`, `TRUE` or empty
- **THEN** the response is 400 `{"error": "Invalid overdue. Allowed values: true, false"}`

#### Scenario: AC6 Invalid sort
- **WHEN** `sort` is `title`, `duedate` or empty
- **THEN** the response is 400 `{"error": "Invalid sort. Allowed values: createdAt, dueDate, priority"}`

#### Scenario: AC6 Invalid order
- **WHEN** `order` is `up`, `DESC` or empty
- **THEN** the response is 400 `{"error": "Invalid order. Allowed values: asc, desc"}`

#### Scenario: AC6 Invalid page
- **WHEN** `page` is `0`, `-1`, `1.5`, `abc`, `01`, `1e1`, `1000000000000000` or empty
- **THEN** the response is 400 `{"error": "Invalid page. Use a number from 1"}`

#### Scenario: AC6 Invalid limit
- **WHEN** `limit` is `0`, `101`, `-1`, `1.5`, `abc` or empty
- **THEN** the response is 400 `{"error": "Invalid limit. Use a number from 1 to 100"}`

#### Scenario: AC6 Several invalid parameters
- **WHEN** `limit=0&sort=title&priority=URGENT` is sent
- **THEN** the response is 400 `{"error": "Invalid priority. Allowed values: LOW, MEDIUM, HIGH"}`

#### Scenario: AC6 Invalid value with an unknown category
- **WHEN** `categoryId=999&page=0` is sent
- **THEN** the response is 400 `{"error": "Invalid page. Use a number from 1"}`

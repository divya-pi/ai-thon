import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertError, createTestApp } from './helpers.ts';

const START = '2026-12-26T05:00:00Z';
const LATER = '2026-12-26T06:30:15Z';
const NO_CONTENT = { status: 204, body: undefined };

const TITLE_REQUIRED = 'Title is required';
const TITLE_TOO_LONG = 'Title must be 100 characters or less';
const INVALID_BODY = 'Invalid request body';
const INVALID_STATUS = 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE';
const INVALID_PRIORITY = 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH';
const INVALID_DATE = 'Invalid due date. Use YYYY-MM-DD';
const NO_CATEGORY = 'Category does not exist';

/** Every invalid value for the fields that POST and PATCH check the same way. */
const invalidFields: { field: string; values: unknown[]; message: string }[] = [
  { field: 'title', values: [null, 5, true, ['A'], '', '   ', '\t\n'], message: TITLE_REQUIRED },
  { field: 'title', values: ['a'.repeat(101), ` ${'a'.repeat(101)} `], message: TITLE_TOO_LONG },
  { field: 'description', values: [123, false, {}, ['text']], message: INVALID_BODY },
  { field: 'status', values: ['done', 'FINISHED', ' TODO', '', 1, null, ['TODO']], message: INVALID_STATUS },
  { field: 'priority', values: ['URGENT', 'high', '', 1, null, ['LOW']], message: INVALID_PRIORITY },
  {
    field: 'dueDate',
    values: [
      '31-12-2026', '2026-02-30', '2026-04-31', '2026-13-01', '2026-00-10', '2026-01-00', '2027-02-29',
      '2026-12-31T00:00:00Z', ' 2026-12-31', '2026-12-31\n', '2026-1-1', '', 20261231, true, ['2026-12-31'],
    ],
    message: INVALID_DATE,
  },
  { field: 'categoryId', values: ['999', 'abc', '', 1, true, ['1'], '01'], message: NO_CATEGORY },
];

test('AC1: POST /todos returns the response in the ticket example', async () => {
  const { send } = createTestApp(START);
  const result = await send('POST', '/todos', { title: 'Prepare demo', priority: 'HIGH', dueDate: '2026-12-31' });
  assert.equal(typeof result.body.id, 'string');
  assert.deepEqual(result, {
    status: 201,
    body: {
      id: result.body.id,
      title: 'Prepare demo',
      description: null,
      status: 'TODO',
      priority: 'HIGH',
      dueDate: '2026-12-31',
      categoryId: null,
      subtasks: [],
      createdAt: START,
      updatedAt: START,
    },
  });
});

test('AC1: POST /todos saves every field', async () => {
  const { send, create } = createTestApp(START);
  const category = await create('/categories', { name: 'Work' });
  const fields = {
    title: 'Old report',
    description: '  Kept as sent  ',
    status: 'DONE',
    priority: 'LOW',
    dueDate: '2020-01-31',
    categoryId: category.id,
  };
  const { status, body } = await send('POST', '/todos', fields);
  assert.equal(status, 201);
  assert.deepEqual(body, { id: body.id, ...fields, subtasks: [], createdAt: START, updatedAt: START });
  assert.deepEqual(await send('GET', `/todos/${body.id}`), { status: 200, body });
});

test('AC1: every status and priority is accepted', async () => {
  const { send } = createTestApp();
  for (const status of ['TODO', 'IN_PROGRESS', 'DONE']) {
    for (const priority of ['LOW', 'MEDIUM', 'HIGH']) {
      const result = await send('POST', '/todos', { title: 'Todo', status, priority });
      assert.deepEqual([result.status, result.body.status, result.body.priority], [201, status, priority]);
    }
  }
});

test('AC2: POST /todos with only a title sets the defaults and trims the title', async () => {
  const { send } = createTestApp(START);
  const { status, body } = await send('POST', '/todos', { title: '  Buy milk  ' });
  assert.equal(status, 201);
  assert.deepEqual(body, {
    id: body.id,
    title: 'Buy milk',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    dueDate: null,
    categoryId: null,
    subtasks: [],
    createdAt: START,
    updatedAt: START,
  });
});

test('AC2: POST /todos accepts null for the optional fields', async () => {
  const { send } = createTestApp();
  const { status, body } = await send('POST', '/todos', { title: 'A', description: null, dueDate: null, categoryId: null });
  assert.equal(status, 201);
  assert.deepEqual([body.description, body.dueDate, body.categoryId], [null, null, null]);
});

test('AC1: POST and PATCH ignore subtasks, app fields and unknown fields', async () => {
  const { send, create } = createTestApp(START);
  const ignored = { subtasks: [{ title: 'A' }], id: '99', createdAt: 'x', updatedAt: 5, extra: true };
  const created = await create('/todos', { title: 'Todo', ...ignored });
  assert.notEqual(created.id, '99');
  assert.deepEqual(created, {
    id: created.id,
    title: 'Todo',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    dueDate: null,
    categoryId: null,
    subtasks: [],
    createdAt: START,
    updatedAt: START,
  });
  const todo = await create(`/todos/${created.id}/subtasks`, { title: 'Kept' });
  for (const subtasks of [[], null, 'text', [{ title: 'New' }]]) {
    assert.deepEqual(await send('PATCH', `/todos/${todo.id}`, { ...ignored, subtasks }), { status: 200, body: todo });
  }
});

test('AC5: POST /todos rejects every invalid field value and creates nothing', async () => {
  const { send } = createTestApp();
  assertError(await send('POST', '/todos', {}), 400, TITLE_REQUIRED, 'no title');
  for (const { field, values, message } of invalidFields) {
    for (const value of values) {
      const result = await send('POST', '/todos', { title: 'Todo', [field]: value });
      assertError(result, 400, message, `${field}: ${JSON.stringify(value)}`);
    }
  }
  assert.deepEqual(await send('GET', '/todos'), { status: 200, body: { data: [], total: 0, page: 1, limit: 20 } });
});

test('AC5: PATCH /todos/{id} rejects every invalid field value and changes nothing', async () => {
  const { send, create, setTime } = createTestApp(START);
  const todo = await create('/todos', { title: 'Todo', description: 'Text', dueDate: '2026-12-31' });
  setTime(LATER);
  for (const { field, values, message } of invalidFields) {
    for (const value of values) {
      const result = await send('PATCH', `/todos/${todo.id}`, { [field]: value });
      assertError(result, 400, message, `${field}: ${JSON.stringify(value)}`);
    }
  }
  assertError(await send('PATCH', `/todos/${todo.id}`, { title: 'New', priority: 'URGENT' }), 400, INVALID_PRIORITY);
  assert.deepEqual((await send('GET', `/todos/${todo.id}`)).body, todo);
});

test('AC5: titles of 1 and 100 characters are accepted by POST and PATCH', async () => {
  const { send, create } = createTestApp();
  const { id } = await create('/todos', { title: 'Todo' });
  for (const title of ['a', 'a'.repeat(100), 'é'.repeat(100)]) {
    const posted = await send('POST', '/todos', { title: `  ${title}  ` });
    assert.deepEqual([posted.status, posted.body.title], [201, title]);
    const patched = await send('PATCH', `/todos/${id}`, { title: `  ${title}  ` });
    assert.deepEqual([patched.status, patched.body.title], [200, title]);
  }
});

test('AC5: a leap day is accepted only in a leap year', async () => {
  const { send } = createTestApp();
  const leap = await send('POST', '/todos', { title: 'Leap', dueDate: '2028-02-29' });
  assert.deepEqual([leap.status, leap.body.dueDate], [201, '2028-02-29']);
  assertError(await send('POST', '/todos', { title: 'Leap', dueDate: '2027-02-29' }), 400, INVALID_DATE);
  assertError(await send('POST', '/todos', { title: 'Leap', dueDate: '2100-02-29' }), 400, INVALID_DATE);
});

test('AC5: the first invalid field is reported, in the listed order', async () => {
  const { send, create } = createTestApp();
  const { id } = await create('/todos', { title: 'Todo' });
  const body: Record<string, unknown> = {
    title: '', description: 1, status: 'bad', priority: 'bad', dueDate: 'bad', categoryId: '999',
  };
  const order: [string, string][] = [
    ['title', TITLE_REQUIRED],
    ['description', INVALID_BODY],
    ['status', INVALID_STATUS],
    ['priority', INVALID_PRIORITY],
    ['dueDate', INVALID_DATE],
    ['categoryId', NO_CATEGORY],
  ];
  for (const [field, message] of order) {
    assertError(await send('POST', '/todos', body), 400, message);
    assertError(await send('PATCH', `/todos/${id}`, body), 400, message);
    if (field === 'title') body.title = 'Valid';
    else delete body[field];
  }
  assert.equal((await send('GET', '/todos')).body.total, 1);
});

test('AC1: GET /todos lists todos with subtasks in creation order', async () => {
  const { send, create, setTime } = createTestApp();
  assert.deepEqual(await send('GET', '/todos'), { status: 200, body: { data: [], total: 0, page: 1, limit: 20 } });
  const ids: string[] = [];
  for (const title of ['C', 'A', 'B']) ids.push((await create('/todos', { title })).id);
  const third = await create(`/todos/${ids[2]}/subtasks`, { title: 'Of B' });
  await create(`/todos/${ids[0]}/subtasks`, { title: 'First of C' });
  await create(`/todos/${ids[0]}/subtasks`, { title: 'Second of C' });
  setTime(LATER);
  const first = (await send('PATCH', `/todos/${ids[0]}`, { title: 'Changed' })).body;
  const second = (await send('GET', `/todos/${ids[1]}`)).body;

  assert.deepEqual(await send('GET', '/todos'), { status: 200, body: { data: [first, second, third], total: 3, page: 1, limit: 20 } });
  assert.deepEqual(first.subtasks.map((subtask: { title: string }) => subtask.title), ['First of C', 'Second of C']);
});

test('AC5: GET, PATCH and DELETE return 404 for an unknown todo', async () => {
  const { send, create } = createTestApp();
  await create('/todos', { title: 'Todo' });
  for (const id of ['999', 'abc', '0', '-1', '1.0', '01', '%20', '9'.repeat(30), 'a'.repeat(500)]) {
    assertError(await send('GET', `/todos/${id}`), 404, 'Todo not found', id);
    assertError(await send('PATCH', `/todos/${id}`, { title: 'New' }), 404, 'Todo not found', id);
    assertError(await send('DELETE', `/todos/${id}`), 404, 'Todo not found', id);
  }
  assert.equal((await send('GET', '/todos')).body.total, 1);
});

test('AC3: PATCH changes only the field sent and updates updatedAt', async () => {
  const { send, create, setTime } = createTestApp(START);
  const work = await create('/categories', { name: 'Work' });
  const home = await create('/categories', { name: 'Home' });
  const { id } = await create('/todos', {
    title: 'Todo', description: 'Text', status: 'IN_PROGRESS', priority: 'HIGH', dueDate: '2026-12-31', categoryId: work.id,
  });
  let expected = await create(`/todos/${id}/subtasks`, { title: 'Subtask' });
  const other = await create('/todos', { title: 'Other' });
  const changes = [
    { priority: 'LOW' }, { title: 'New' }, { description: '' }, { status: 'TODO' }, { dueDate: '2027-01-01' }, { categoryId: home.id },
  ];
  for (const [index, change] of changes.entries()) {
    const updatedAt = `2026-12-26T06:00:0${index}Z`;
    setTime(updatedAt);
    expected = { ...expected, ...change, updatedAt };
    assert.deepEqual(await send('PATCH', `/todos/${id}`, change), { status: 200, body: expected });
    assert.deepEqual((await send('GET', `/todos/${id}`)).body, expected);
  }
  assert.deepEqual((await send('GET', `/todos/${other.id}`)).body, other);
});

test('AC3: PATCH with null clears description, dueDate and categoryId', async () => {
  const { send, create, setTime } = createTestApp(START);
  const category = await create('/categories', { name: 'Work' });
  const todo = await create('/todos', { title: 'Todo', description: 'Text', dueDate: '2026-12-31', categoryId: category.id });
  setTime(LATER);
  const cleared = { description: null, dueDate: null, categoryId: null };
  const expected = { ...todo, ...cleared, updatedAt: LATER };
  assert.deepEqual(await send('PATCH', `/todos/${todo.id}`, cleared), { status: 200, body: expected });
  assert.deepEqual((await send('GET', `/todos/${todo.id}`)).body, expected);
});

test('AC3: PATCH with an empty object changes only updatedAt', async () => {
  const { send, create, setTime } = createTestApp(START);
  const todo = await create('/todos', { title: 'Todo', description: 'Text' });
  setTime(LATER);
  assert.deepEqual(await send('PATCH', `/todos/${todo.id}`, {}), { status: 200, body: { ...todo, updatedAt: LATER } });
});

test('AC4: a todo with an open subtask cannot be set to DONE', async () => {
  const { send, create, setTime } = createTestApp(START);
  const { id } = await create('/todos', { title: 'Todo' });
  await create(`/todos/${id}/subtasks`, { title: 'Done', done: true });
  const todo = await create(`/todos/${id}/subtasks`, { title: 'Open' });
  setTime(LATER);
  assertError(await send('PATCH', `/todos/${id}`, { title: 'New', status: 'DONE' }), 409, 'Complete all subtasks first');
  assertError(await send('PATCH', `/todos/${id}`, { status: 'DONE', dueDate: 'bad' }), 400, INVALID_DATE);
  assert.deepEqual((await send('GET', `/todos/${id}`)).body, todo);
  assert.equal((await send('PATCH', `/todos/${id}`, { status: 'IN_PROGRESS' })).status, 200);
});

test('AC4: a todo with no subtasks or only done subtasks can be set to DONE', async () => {
  const { send, create } = createTestApp();
  const empty = await create('/todos', { title: 'Empty' });
  const full = await create('/todos', { title: 'Full' });
  await create(`/todos/${full.id}/subtasks`, { title: 'Done', done: true });
  // An open subtask in another todo must not matter.
  const other = await create('/todos', { title: 'Other' });
  await create(`/todos/${other.id}/subtasks`, { title: 'Open' });
  for (const { id } of [empty, full]) {
    const result = await send('PATCH', `/todos/${id}`, { status: 'DONE' });
    assert.deepEqual([result.status, result.body.status], [200, 'DONE']);
    assert.equal((await send('PATCH', `/todos/${id}`, { status: 'DONE' })).status, 200, 'DONE again');
  }
});

test('AC1: DELETE /todos/{id} deletes the todo and its subtasks', async () => {
  const { db, send, create } = createTestApp();
  const { id } = await create('/todos', { title: 'Todo' });
  const todo = await create(`/todos/${id}/subtasks`, { title: 'Subtask', done: true });
  const subtaskUrl = `/todos/${id}/subtasks/${todo.subtasks[0].id}`;
  await send('PATCH', `/todos/${id}`, { status: 'DONE' });
  const { id: otherId } = await create('/todos', { title: 'Other' });
  const other = await create(`/todos/${otherId}/subtasks`, { title: 'Kept' });

  assert.deepEqual(await send('DELETE', `/todos/${id}`), NO_CONTENT);
  assertError(await send('GET', `/todos/${id}`), 404, 'Todo not found');
  assertError(await send('DELETE', `/todos/${id}`), 404, 'Todo not found');
  assertError(await send('PATCH', subtaskUrl, { done: false }), 404, 'Todo not found');
  assertError(await send('DELETE', subtaskUrl), 404, 'Todo not found');
  assert.deepEqual((await send('GET', '/todos')).body, { data: [other], total: 1, page: 1, limit: 20 });
  // The API cannot show orphaned rows, so count them in the database.
  assert.equal(db.prepare('SELECT count(*) AS n FROM subtasks').get()?.n, 1);
});

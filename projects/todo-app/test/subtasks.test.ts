import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertError, createTestApp } from './helpers.ts';

const START = '2026-12-26T05:00:00Z';
const LATER = '2026-12-26T06:30:15Z';
const NO_CONTENT = { status: 204, body: undefined };

const TITLE_REQUIRED = 'Title is required';
const TITLE_TOO_LONG = 'Title must be 100 characters or less';
const INVALID_BODY = 'Invalid request body';
const ALREADY_DONE = 'Todo is already done';

/** Creates a todo with two subtasks: "First" and "Second". */
async function setUp({ done = false, status = 'TODO' } = {}) {
  const api = createTestApp(START);
  const { id } = await api.create('/todos', { title: 'Todo' });
  await api.create(`/todos/${id}/subtasks`, { title: 'First', done });
  await api.create(`/todos/${id}/subtasks`, { title: 'Second', done });
  const { status: code, body: todo } = await api.send('PATCH', `/todos/${id}`, { status });
  assert.equal(code, 200);
  const url = `/todos/${id}/subtasks`;
  const [first, second] = todo.subtasks;
  return { ...api, todo, todoUrl: `/todos/${id}`, url, first, second, firstUrl: `${url}/${first.id}`, secondUrl: `${url}/${second.id}` };
}

test('AC1: POST subtasks returns 201 and the todo with the new subtask last', async () => {
  const { send, create } = createTestApp(START);
  const todo = await create('/todos', { title: 'Todo' });
  const url = `/todos/${todo.id}/subtasks`;

  const one = await send('POST', url, { title: ' Write slides ', id: '99', extra: 1 });
  const first = { id: one.body.subtasks[0].id, title: 'Write slides', done: false };
  assert.equal(typeof first.id, 'string');
  assert.deepEqual(one, { status: 201, body: { ...todo, subtasks: [first] } });

  const two = await send('POST', url, { title: 'Rehearse', done: true });
  const second = { id: two.body.subtasks[1].id, title: 'Rehearse', done: true };
  assert.notEqual(second.id, first.id);
  assert.deepEqual(two, { status: 201, body: { ...todo, subtasks: [first, second] } });
  assert.deepEqual((await send('GET', `/todos/${todo.id}`)).body, two.body);
});

test('AC2: a subtask posted without done is not done', async () => {
  const { create } = createTestApp();
  const { id } = await create('/todos', { title: 'Todo' });
  const todo = await create(`/todos/${id}/subtasks`, { title: 'Subtask' });
  assert.equal(todo.subtasks[0].done, false);
});

test('AC3: PATCH subtask changes only the fields sent and updates the todo', async () => {
  const { send, setTime, todo, todoUrl, first, second, firstUrl } = await setUp();
  setTime(LATER);
  const base = { ...todo, updatedAt: LATER };
  const steps = [
    { sent: { done: true }, expected: { ...first, done: true } },
    { sent: { title: ' Renamed ' }, expected: { ...first, done: true, title: 'Renamed' } },
    { sent: {}, expected: { ...first, done: true, title: 'Renamed' } },
    { sent: { title: 'Both', done: false }, expected: { ...first, done: false, title: 'Both' } },
  ];
  for (const { sent, expected } of steps) {
    const body = { ...base, subtasks: [expected, second] };
    assert.deepEqual(await send('PATCH', firstUrl, sent), { status: 200, body });
    assert.deepEqual((await send('GET', todoUrl)).body, body);
  }
});

test('AC1: DELETE subtask returns 204 and keeps the other subtask', async () => {
  const { send, todo, todoUrl, second, firstUrl } = await setUp();
  assert.deepEqual(await send('DELETE', firstUrl), NO_CONTENT);
  assert.deepEqual((await send('GET', todoUrl)).body, { ...todo, subtasks: [second] });
  assertError(await send('DELETE', firstUrl), 404, 'Subtask not found');
});

test('AC3: adding, changing and deleting a subtask set updatedAt and keep createdAt', async () => {
  const { send, setTime, todoUrl, url, firstUrl } = await setUp();
  const requests = [
    () => send('POST', url, { title: 'Third' }),
    () => send('PATCH', firstUrl, { done: true }),
    () => send('DELETE', firstUrl),
  ];
  for (const [index, request] of requests.entries()) {
    const time = `2026-12-26T07:00:0${index}Z`;
    setTime(time);
    assert.ok((await request()).status < 300);
    const { body } = await send('GET', todoUrl);
    assert.deepEqual([body.updatedAt, body.createdAt], [time, START]);
  }
});

test('AC5: POST and PATCH subtask reject invalid titles and change nothing', async () => {
  const { send, setTime, todo, todoUrl, url, firstUrl } = await setUp();
  setTime(LATER);
  assertError(await send('POST', url, {}), 400, TITLE_REQUIRED);
  assertError(await send('POST', url, { done: true }), 400, TITLE_REQUIRED);
  for (const title of [null, 5, true, ['A'], '', '   ']) {
    assertError(await send('POST', url, { title }), 400, TITLE_REQUIRED, `POST ${title}`);
    assertError(await send('PATCH', firstUrl, { title }), 400, TITLE_REQUIRED, `PATCH ${title}`);
  }
  assertError(await send('POST', url, { title: 'a'.repeat(101) }), 400, TITLE_TOO_LONG);
  assertError(await send('PATCH', firstUrl, { title: 'a'.repeat(101) }), 400, TITLE_TOO_LONG);
  assert.deepEqual((await send('GET', todoUrl)).body, todo);
});

test('AC5: subtask titles of 1 and 100 characters are accepted by POST and PATCH', async () => {
  const { send, url, firstUrl } = await setUp();
  for (const title of ['a', 'a'.repeat(100)]) {
    const posted = await send('POST', url, { title: ` ${title} ` });
    assert.deepEqual([posted.status, posted.body.subtasks.at(-1).title], [201, title]);
    const patched = await send('PATCH', firstUrl, { title: ` ${title} ` });
    assert.deepEqual([patched.status, patched.body.subtasks[0].title], [200, title]);
  }
});

test('AC5: POST and PATCH subtask reject a done value that is not true or false', async () => {
  const { send, setTime, todo, todoUrl, url, firstUrl } = await setUp();
  setTime(LATER);
  for (const done of ['yes', 'true', 1, 0, null, []]) {
    assertError(await send('POST', url, { title: 'New', done }), 400, INVALID_BODY, `POST ${done}`);
    assertError(await send('PATCH', firstUrl, { title: 'New', done }), 400, INVALID_BODY, `PATCH ${done}`);
    assertError(await send('PATCH', firstUrl, { done }), 400, INVALID_BODY, `PATCH only ${done}`);
  }
  assertError(await send('POST', url, { title: '', done: 'yes' }), 400, TITLE_REQUIRED, 'title comes first');
  assertError(await send('PATCH', firstUrl, { title: '', done: 'yes' }), 400, TITLE_REQUIRED, 'title comes first');
  assert.deepEqual((await send('GET', todoUrl)).body, todo);
});

test('AC5: subtask endpoints return 404 for an unknown todo', async () => {
  const { send, first } = await setUp();
  for (const id of ['999', 'abc']) {
    assertError(await send('POST', `/todos/${id}/subtasks`, { title: 'New' }), 404, 'Todo not found');
    assertError(await send('PATCH', `/todos/${id}/subtasks/${first.id}`, { done: true }), 404, 'Todo not found');
    assertError(await send('DELETE', `/todos/${id}/subtasks/${first.id}`), 404, 'Todo not found');
  }
});

test('AC5: PATCH and DELETE return 404 for a subtask that is not in the todo', async () => {
  const { send, create, setTime, todo, todoUrl, first, url } = await setUp();
  const { id } = await create('/todos', { title: 'Other' });
  const other = await create(`/todos/${id}/subtasks`, { title: 'Of other' });
  setTime(LATER);
  const urls = [`${url}/999`, `${url}/abc`, `${url}/0`, `${url}/${other.subtasks[0].id}`, `/todos/${id}/subtasks/${first.id}`];
  for (const subtaskUrl of urls) {
    assertError(await send('PATCH', subtaskUrl, { done: true }), 404, 'Subtask not found', subtaskUrl);
    assertError(await send('DELETE', subtaskUrl), 404, 'Subtask not found', subtaskUrl);
  }
  assert.deepEqual((await send('GET', todoUrl)).body, todo);
  assert.deepEqual((await send('GET', `/todos/${id}`)).body, other);
});

test('AC4: a DONE todo cannot get a new subtask', async () => {
  const { send, create, setTime, todo, todoUrl, url } = await setUp({ done: true, status: 'DONE' });
  setTime(LATER);
  for (const body of [{ title: 'New' }, { title: 'New', done: false }, { title: 'New', done: true }]) {
    assertError(await send('POST', url, body), 409, ALREADY_DONE);
  }
  assertError(await send('POST', url, { title: '' }), 400, TITLE_REQUIRED, 'fields are checked first');
  assert.deepEqual((await send('GET', todoUrl)).body, todo);

  const created = await create('/todos', { title: 'Created as DONE', status: 'DONE' });
  assertError(await send('POST', `/todos/${created.id}/subtasks`, { title: 'New' }), 409, ALREADY_DONE);
});

test('AC4: a subtask of a DONE todo cannot be reopened', async () => {
  const { send, setTime, todo, todoUrl, firstUrl } = await setUp({ done: true, status: 'DONE' });
  setTime(LATER);
  assertError(await send('PATCH', firstUrl, { done: false }), 409, ALREADY_DONE);
  assertError(await send('PATCH', firstUrl, { title: 'New', done: false }), 409, ALREADY_DONE);
  assert.deepEqual((await send('GET', todoUrl)).body, todo);
});

test('AC4: subtasks can be added and reopened after the todo leaves DONE', async () => {
  const { send, todoUrl, url, firstUrl } = await setUp({ done: true, status: 'DONE' });
  assert.equal((await send('PATCH', todoUrl, { status: 'IN_PROGRESS' })).status, 200);
  assert.equal((await send('POST', url, { title: 'Third', done: true })).status, 201);
  assert.equal((await send('PATCH', firstUrl, { done: false })).status, 200);
  assertError(await send('PATCH', todoUrl, { status: 'DONE' }), 409, 'Complete all subtasks first');
  assert.equal((await send('PATCH', firstUrl, { done: true })).status, 200);
  assert.equal((await send('PATCH', todoUrl, { status: 'DONE' })).status, 200);
});

test('AC4: a subtask of a DONE todo can be renamed, kept done and deleted', async () => {
  const { send, todo, todoUrl, first, second, firstUrl, secondUrl } = await setUp({ done: true, status: 'DONE' });
  const renamed = { ...todo, subtasks: [{ ...first, title: 'Renamed' }, second] };
  assert.deepEqual(await send('PATCH', firstUrl, { title: 'Renamed' }), { status: 200, body: renamed });
  assert.deepEqual(await send('PATCH', firstUrl, { done: true }), { status: 200, body: renamed });
  assert.deepEqual(await send('DELETE', secondUrl), NO_CONTENT);
  assert.deepEqual((await send('GET', todoUrl)).body, { ...renamed, subtasks: renamed.subtasks.slice(0, 1) });
});

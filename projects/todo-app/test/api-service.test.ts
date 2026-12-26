import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertError, createTestApp } from './helpers.ts';
import type { Method } from './helpers.ts';

const INVALID_BODY = 'Invalid request body';
const BODY_LIMIT = 1024 * 1024;

/** Creates a category, a todo and a subtask, and lists every endpoint that reads a body. */
async function setUp() {
  const api = createTestApp();
  await api.create('/categories', { name: 'Work' });
  const { id } = await api.create('/todos', { title: 'Todo' });
  const todo = await api.create(`/todos/${id}/subtasks`, { title: 'Subtask' });
  const endpoints: [Method, string][] = [
    ['POST', '/categories'],
    ['POST', '/todos'],
    ['PATCH', `/todos/${id}`],
    ['POST', `/todos/${id}/subtasks`],
    ['PATCH', `/todos/${id}/subtasks/${todo.subtasks[0].id}`],
  ];
  return { ...api, todo, endpoints };
}

test('AC5: unknown routes and methods return 404 Not found', async () => {
  const { send } = createTestApp();
  const requests: [Method, string][] = [['GET', '/unknown'], ['PUT', '/todos'], ['GET', '/'], ['GET', '/todos/%zz']];
  for (const [method, url] of requests) {
    assertError(await send(method, url), 404, 'Not found', `${method} ${url}`);
  }
});

test('AC5: a database failure returns 500 without details', async () => {
  const { db, send } = createTestApp();
  db.close();
  assertError(await send('GET', '/todos'), 500, 'Internal server error');
});

test('AC5: every POST and PATCH endpoint rejects a body that is not a JSON object', async () => {
  const { send, todo, endpoints } = await setUp();
  for (const [method, url] of endpoints) {
    for (const body of ['{"title":', '', '   ', '[]', 'null', '"text"', '1', 'true', undefined]) {
      assertError(await send(method, url, body), 400, INVALID_BODY, `${method} ${url} ${body}`);
    }
  }
  assert.deepEqual((await send('GET', '/todos')).body, { data: [todo], total: 1, page: 1, limit: 20 });
  assert.equal((await send('GET', '/categories')).body.data.length, 1);
});

test('AC5: every POST and PATCH endpoint rejects a body that is too large', async () => {
  const { send, todo, endpoints } = await setUp();
  const start = '{"title":"Big","name":"Big","description":"';
  const tooLarge = `${start}${'a'.repeat(BODY_LIMIT + 1 - start.length - 2)}"}`;
  assert.equal(Buffer.byteLength(tooLarge), BODY_LIMIT + 1);
  for (const [method, url] of endpoints) {
    assertError(await send(method, url, tooLarge), 400, INVALID_BODY, `${method} ${url}`);
  }
  assert.deepEqual((await send('GET', '/todos')).body, { data: [todo], total: 1, page: 1, limit: 20 });
});

test('AC1: a body of exactly 1 MiB is accepted', async () => {
  const { send } = createTestApp();
  const start = '{"title":"Big","description":"';
  const body = `${start}${'a'.repeat(BODY_LIMIT - start.length - 2)}"}`;
  assert.equal((await send('POST', '/todos', body)).status, 201);
});

test('AC5: an invalid body is reported before an unknown todo or subtask', async () => {
  const { send, todo } = await setUp();
  assertError(await send('PATCH', '/todos/999', '{"title":'), 400, INVALID_BODY);
  assertError(await send('POST', '/todos/999/subtasks', '{"title":'), 400, INVALID_BODY);
  assertError(await send('PATCH', `/todos/${todo.id}/subtasks/999`, '{"title":'), 400, INVALID_BODY);
});

test('AC5: an unknown todo or subtask is reported before an invalid field', async () => {
  const { send, todo } = await setUp();
  assertError(await send('PATCH', '/todos/999', { title: '' }), 404, 'Todo not found');
  assertError(await send('POST', '/todos/999/subtasks', { title: '' }), 404, 'Todo not found');
  assertError(await send('PATCH', `/todos/${todo.id}/subtasks/999`, { title: '' }), 404, 'Subtask not found');
});

test('AC1: the body is read as JSON whatever its content type', async () => {
  const { send } = createTestApp();
  for (const type of ['application/json', 'text/plain', 'application/x-www-form-urlencoded', 'not a type']) {
    const result = await send('POST', '/todos', '{"title":"Any type"}', { 'content-type': type });
    assert.equal(result.status, 201, type);
    assert.equal(result.body.title, 'Any type');
  }
});

test('AC1: DELETE ignores its body and content type', async () => {
  for (const body of ['', '{"title":', '[]']) {
    const { send, todo } = await setUp();
    const headers = { 'content-type': 'application/json' };
    const urls = [`/todos/${todo.id}/subtasks/${todo.subtasks[0].id}`, `/todos/${todo.id}`, '/categories/1'];
    for (const url of urls) {
      assert.deepEqual(await send('DELETE', url, body, headers), { status: 204, body: undefined }, `${url} ${body}`);
    }
  }
});

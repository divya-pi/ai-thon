import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertError, createTestApp } from './helpers.ts';

const NO_CONTENT = { status: 204, body: undefined };

test('AC1: POST /categories returns 201 and the trimmed category', async () => {
  const { send } = createTestApp();
  const { status, body } = await send('POST', '/categories', { name: '  Work ', extra: 1 });
  assert.equal(status, 201);
  assert.equal(typeof body.id, 'string');
  assert.deepEqual(body, { id: body.id, name: 'Work' });
});

test('AC5: POST /categories without a usable name returns 400', async () => {
  const { send } = createTestApp();
  for (const body of [{}, { name: null }, { name: 5 }, { name: true }, { name: ['Work'] }, { name: '' }, { name: '   ' }]) {
    assertError(await send('POST', '/categories', body), 400, 'Category name is required', JSON.stringify(body));
  }
  assert.deepEqual(await send('GET', '/categories'), { status: 200, body: { data: [] } });
});

test('AC5: a duplicate category name returns 409 whatever its case or spaces', async () => {
  const { send, create } = createTestApp();
  const work = await create('/categories', { name: 'Work' });
  const school = await create('/categories', { name: 'École' });
  for (const name of ['Work', 'wORK', ' work ', 'école', 'ÉCOLE']) {
    assertError(await send('POST', '/categories', { name }), 409, 'Category already exists', name);
  }
  assert.deepEqual((await send('GET', '/categories')).body, { data: [work, school] });
});

test('AC1: the name of a deleted category can be used again', async () => {
  const { send, create } = createTestApp();
  const { id } = await create('/categories', { name: 'Work' });
  assert.deepEqual(await send('DELETE', `/categories/${id}`), NO_CONTENT);
  assert.equal((await send('POST', '/categories', { name: 'work' })).status, 201);
});

test('AC1: GET /categories lists categories in creation order without a total', async () => {
  const { send, create } = createTestApp();
  assert.deepEqual(await send('GET', '/categories'), { status: 200, body: { data: [] } });
  const work = await create('/categories', { name: 'Work' });
  const home = await create('/categories', { name: 'Home' });
  assert.deepEqual(await send('GET', '/categories'), { status: 200, body: { data: [work, home] } });
});

test('AC1: DELETE /categories/{id} removes only that unused category', async () => {
  const { send, create } = createTestApp();
  const work = await create('/categories', { name: 'Work' });
  const home = await create('/categories', { name: 'Home' });
  assert.deepEqual(await send('DELETE', `/categories/${work.id}`), NO_CONTENT);
  assert.deepEqual((await send('GET', '/categories')).body, { data: [home] });
  assertError(await send('DELETE', `/categories/${work.id}`), 404, 'Category not found');
});

test('AC4: a category used by a todo of any status cannot be deleted', async () => {
  for (const status of ['TODO', 'IN_PROGRESS', 'DONE']) {
    const { send, create } = createTestApp();
    const category = await create('/categories', { name: 'Work' });
    const todo = await create('/todos', { title: 'Todo', status, categoryId: category.id });
    assertError(await send('DELETE', `/categories/${category.id}`), 409, 'Category is in use', status);
    assert.deepEqual((await send('GET', '/categories')).body, { data: [category] });
    assert.deepEqual((await send('GET', `/todos/${todo.id}`)).body, todo);
  }
});

test('AC4: a category can be deleted once no todo uses it', async () => {
  const { send, create } = createTestApp();
  const category = await create('/categories', { name: 'Work' });
  const url = `/categories/${category.id}`;
  const first = await create('/todos', { title: 'First', categoryId: category.id });
  const second = await create('/todos', { title: 'Second', categoryId: category.id });
  assert.deepEqual(await send('DELETE', `/todos/${first.id}`), NO_CONTENT);
  assertError(await send('DELETE', url), 409, 'Category is in use');
  assert.equal((await send('PATCH', `/todos/${second.id}`, { categoryId: null })).status, 200);
  assert.deepEqual(await send('DELETE', url), NO_CONTENT);

  const other = await create('/categories', { name: 'Home' });
  const last = await create('/todos', { title: 'Last', categoryId: other.id });
  assert.deepEqual(await send('DELETE', `/todos/${last.id}`), NO_CONTENT);
  assert.deepEqual(await send('DELETE', `/categories/${other.id}`), NO_CONTENT);
});

test('AC5: deleting an unknown category returns 404', async () => {
  const { send, create } = createTestApp();
  await create('/categories', { name: 'Work' });
  for (const id of ['999', 'abc', '0', '-1', '1.0', '01', '9'.repeat(30)]) {
    assertError(await send('DELETE', `/categories/${id}`), 404, 'Category not found', id);
  }
  assert.equal((await send('GET', '/categories')).body.data.length, 1);
});

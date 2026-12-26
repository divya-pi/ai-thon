import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertError, createTestApp } from './helpers.ts';
import type { Result } from './helpers.ts';

const START = '2026-12-26T05:00:00Z';
const LATER = '2026-12-26T06:30:15Z';

const INVALID_STATUS = 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE';
const INVALID_PRIORITY = 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH';
const INVALID_OVERDUE = 'Invalid overdue. Allowed values: true, false';
const INVALID_SORT = 'Invalid sort. Allowed values: createdAt, dueDate, priority';
const INVALID_ORDER = 'Invalid order. Allowed values: asc, desc';
const INVALID_PAGE = 'Invalid page. Use a number from 1';
const INVALID_LIMIT = 'Invalid limit. Use a number from 1 to 100';

const EMPTY: Result = { status: 200, body: { data: [], total: 0, page: 1, limit: 20 } };

type Fields = Record<string, unknown> & { title: string };

/** Creates the todos in order, in the same second, and adds helpers that list titles. */
async function setUp(todos: Fields[] = [], categories: string[] = []) {
  const api = createTestApp(START);
  for (const name of categories) await api.create('/categories', { name });
  const ids: Record<string, string> = {};
  for (const todo of todos) ids[todo.title] = (await api.create('/todos', todo)).id;

  /** Asserts a first page of the default size that holds exactly these titles. */
  async function assertTitles(query: string, titles: string[]): Promise<void> {
    const { status, body } = await api.send('GET', `/todos?${query}`);
    assert.equal(status, 200, query);
    assert.deepEqual(
      { ...body, data: body.data.map((todo: Fields) => todo.title) },
      { data: titles, total: titles.length, page: 1, limit: 20 },
      query,
    );
  }

  return { ...api, ids, assertTitles };
}

const numbered = (count: number): Fields[] => Array.from({ length: count }, (_, index) => ({ title: `T${index + 1}` }));

test('AC1: status, priority and categoryId each work alone', async () => {
  const { assertTitles } = await setUp(
    [
      { title: 'A', status: 'TODO', priority: 'LOW', categoryId: '1' },
      { title: 'B', status: 'IN_PROGRESS', priority: 'HIGH', categoryId: '2' },
      { title: 'C', status: 'DONE', priority: 'MEDIUM' },
      { title: 'D', status: 'TODO', priority: 'HIGH', categoryId: '1' },
    ],
    ['Work', 'Home'],
  );
  await assertTitles('status=TODO', ['A', 'D']);
  await assertTitles('status=IN_PROGRESS', ['B']);
  await assertTitles('status=DONE', ['C']);
  await assertTitles('priority=LOW', ['A']);
  await assertTitles('priority=MEDIUM', ['C']);
  await assertTitles('priority=HIGH', ['B', 'D']);
  await assertTitles('categoryId=1', ['A', 'D']);
  await assertTitles('categoryId=2', ['B']);
});

test('AC1: several filters together return only todos that match all of them', async () => {
  const match = { status: 'TODO', priority: 'HIGH', categoryId: '1', description: 'demo', dueDate: '2026-12-25' };
  const { assertTitles } = await setUp(
    [
      { ...match, title: 'Match 1' },
      { ...match, title: 'Other status', status: 'IN_PROGRESS' },
      { ...match, title: 'Other priority', priority: 'LOW' },
      { ...match, title: 'Other category', categoryId: '2' },
      { ...match, title: 'No category', categoryId: null },
      { ...match, title: 'Other text', description: 'slides' },
      { ...match, title: 'Not overdue', dueDate: '2026-12-26' },
      { ...match, title: 'Match 2 demo', description: null },
    ],
    ['Work', 'Home'],
  );
  await assertTitles('status=TODO&priority=HIGH&categoryId=1&search=demo&overdue=true', ['Match 1', 'Match 2 demo']);
  await assertTitles('status=IN_PROGRESS&priority=HIGH', ['Other status']);
  await assertTitles('status=DONE&priority=HIGH', []);
});

test('AC1: unknown parameters are ignored', async () => {
  const { send } = await setUp(numbered(2));
  assert.deepEqual(await send('GET', '/todos?colour=red&Status=bad'), await send('GET', '/todos'));
});

test('AC1: a repeated categoryId uses the last value', async () => {
  const { assertTitles } = await setUp(
    [{ title: 'A', categoryId: '1' }, { title: 'B', categoryId: '2' }, { title: 'C' }],
    ['Work', 'Home'],
  );
  await assertTitles('categoryId=1&categoryId=2', ['B']);
  await assertTitles('categoryId=2&categoryId=1', ['A']);
  await assertTitles('categoryId=1&categoryId=999', []);
  await assertTitles('categoryId=abc&categoryId=1', ['A']);
});

test('AC1: search looks in the title and the description only', async () => {
  const { ids, create, assertTitles } = await setUp([
    { title: 'Prepare demo' },
    { title: 'Slides', description: 'For the demonstration' },
    { title: 'Neither', description: 'Text' },
    { title: 'Subtask only' },
  ]);
  await create(`/todos/${ids['Subtask only']}/subtasks`, { title: 'demo' });
  await assertTitles('search=demo', ['Prepare demo', 'Slides']);
  await assertTitles('search=nothing', []);
  // A missing description holds no text, and one match cannot span both fields.
  await assertTitles('search=null', []);
  await assertTitles('search=NeitherText', []);
  await assertTitles('search=Neither%20Text', []);
});

test('AC1: search matches every character literally', async () => {
  const titles = ['100% done', '1000 done', 'a_b', 'axb', 'back\\slash', "it's", 'say "hi"', 'star*', '[x]'];
  const { assertTitles } = await setUp(titles.map((title) => ({ title })));
  const searches = [
    ['100%', '100% done'], ['%', '100% done'], ['a_b', 'a_b'], ['_', 'a_b'], ['\\', 'back\\slash'],
    ["'", "it's"], ['"', 'say "hi"'], ['*', 'star*'], ['[x]', '[x]'],
  ] as const;
  for (const [text, title] of searches) await assertTitles(`search=${encodeURIComponent(text)}`, [title]);
});

test('AC1: search ignores spaces around the text and keeps spaces inside it', async () => {
  const { assertTitles } = await setUp([{ title: 'Buy milk' }, { title: 'Buymilk' }, { title: 'Buy  milk' }]);
  await assertTitles('search=%20buy%20milk%20', ['Buy milk']);
  await assertTitles('search=%20%20buymilk', ['Buymilk']);
  await assertTitles('search=buy%20%20milk', ['Buy  milk']);
});

test('AC1: a blank search applies no filter', async () => {
  const { assertTitles } = await setUp([{ title: 'Oneword' }, { title: 'Two words', description: 'Text' }]);
  for (const search of ['search=', 'search=%20', 'search=%20%20', 'search']) {
    await assertTitles(search, ['Oneword', 'Two words']);
  }
});

test('AC1: a repeated search uses the last value', async () => {
  const { assertTitles } = await setUp([{ title: 'Buy milk' }, { title: 'Prepare demo' }]);
  await assertTitles('search=milk&search=demo', ['Prepare demo']);
  await assertTitles('search=demo&search=%20milk%20', ['Buy milk']);
  await assertTitles('search=milk&search=', ['Buy milk', 'Prepare demo']);
});

test('AC1: overdue=true returns todos due before today in UTC', async () => {
  const { setTime, assertTitles } = await setUp([
    { title: 'Yesterday', dueDate: '2026-12-25' },
    { title: 'Today', dueDate: '2026-12-26' },
    { title: 'Tomorrow', dueDate: '2026-12-27' },
    { title: 'Never' },
  ]);
  for (const time of ['2026-12-26T00:00:00Z', '2026-12-26T23:59:59Z']) {
    setTime(time);
    await assertTitles('overdue=true', ['Yesterday']);
  }
  setTime('2026-12-27T00:00:00Z');
  await assertTitles('overdue=true', ['Yesterday', 'Today']);
});

test('AC1: a DONE todo is not overdue', async () => {
  const dueDate = '2020-01-01';
  const { ids, send, assertTitles } = await setUp([
    { title: 'Done', status: 'DONE', dueDate },
    { title: 'Started', status: 'IN_PROGRESS', dueDate },
    { title: 'New', status: 'TODO', dueDate },
  ]);
  await assertTitles('overdue=true', ['Started', 'New']);
  await assertTitles('overdue=true&status=DONE', []);
  assert.equal((await send('PATCH', `/todos/${ids['New']}`, { status: 'DONE' })).status, 200);
  await assertTitles('overdue=true', ['Started']);
});

test('AC1: overdue=false has no effect', async () => {
  const { send } = await setUp([
    { title: 'Past', dueDate: '2020-01-01' },
    { title: 'Future', dueDate: '2030-01-01' },
    { title: 'Done', status: 'DONE', dueDate: '2020-01-01' },
    { title: 'Never' },
  ]);
  const all = await send('GET', '/todos');
  assert.equal(all.body.total, 4);
  assert.deepEqual(await send('GET', '/todos?overdue=false'), all);
  assert.deepEqual(await send('GET', '/todos?overdue=false&status=DONE'), await send('GET', '/todos?status=DONE'));
});

test('AC2: status and priority are not case-sensitive', async () => {
  const { assertTitles } = await setUp([
    { title: 'A', status: 'IN_PROGRESS', priority: 'HIGH' },
    { title: 'B', status: 'TODO', priority: 'LOW' },
    { title: 'C', status: 'DONE', priority: 'MEDIUM' },
  ]);
  await assertTitles('status=in_progress&priority=High', ['A']);
  await assertTitles('status=IN_PROGRESS&priority=HIGH', ['A']);
  await assertTitles('status=Todo', ['B']);
  await assertTitles('status=done', ['C']);
  await assertTitles('priority=low', ['B']);
  await assertTitles('priority=mEdIuM', ['C']);
});

test('AC2: search is not case-sensitive in any language', async () => {
  const { assertTitles } = await setUp([
    { title: 'Visit École' },
    { title: 'Trip', description: 'See МОСКВА' },
    { title: 'Ecole' },
  ]);
  for (const text of ['VISIT', 'visit', 'éCOLE', 'ÉCOLE', 'école']) {
    await assertTitles(`search=${encodeURIComponent(text)}`, ['Visit École']);
  }
  await assertTitles(`search=${encodeURIComponent('москва')}`, ['Trip']);
  await assertTitles('search=SEE', ['Trip']);
});

test('AC3: priority sorts LOW, MEDIUM, HIGH in asc and the reverse in desc', async () => {
  const { assertTitles } = await setUp([
    { title: 'High', priority: 'HIGH' },
    { title: 'Low', priority: 'LOW' },
    { title: 'Medium', priority: 'MEDIUM' },
  ]);
  await assertTitles('sort=priority', ['Low', 'Medium', 'High']);
  await assertTitles('sort=priority&order=asc', ['Low', 'Medium', 'High']);
  await assertTitles('sort=priority&order=desc', ['High', 'Medium', 'Low']);
});

test('AC4: todos without a due date come last in both orders', async () => {
  const { assertTitles } = await setUp([
    { title: 'A' },
    { title: 'B', dueDate: '2026-12-31' },
    { title: 'C', dueDate: '2026-12-01' },
    { title: 'D' },
  ]);
  await assertTitles('sort=dueDate', ['C', 'B', 'A', 'D']);
  await assertTitles('sort=dueDate&order=asc', ['C', 'B', 'A', 'D']);
  await assertTitles('sort=dueDate&order=desc', ['B', 'C', 'A', 'D']);
});

test('AC4: createdAt sorts by creation order, exactly reversed in desc, across and within seconds', async () => {
  const { create, setTime, assertTitles } = await setUp([{ title: 'A' }, { title: 'B' }, { title: 'C' }]);
  setTime(LATER);
  await create('/todos', { title: 'D' });
  await create('/todos', { title: 'E' });
  for (const query of ['', 'sort=createdAt', 'order=asc', 'sort=createdAt&order=asc']) {
    await assertTitles(query, ['A', 'B', 'C', 'D', 'E']);
  }
  for (const query of ['order=desc', 'sort=createdAt&order=desc']) {
    await assertTitles(query, ['E', 'D', 'C', 'B', 'A']);
  }
});

test('AC4: same-second todos keep their order in every sort, also after a todo is changed', async () => {
  const same = { dueDate: '2026-12-31', priority: 'HIGH' };
  const { ids, send, create, setTime, assertTitles } = await setUp([
    { title: 'A', ...same },
    { title: 'B', ...same },
    { title: 'Early', dueDate: '2026-12-01', priority: 'LOW' },
    { title: 'C', ...same },
  ]);
  async function assertOrders(): Promise<void> {
    await assertTitles('sort=createdAt&order=asc', ['A', 'B', 'Early', 'C']);
    await assertTitles('sort=createdAt&order=desc', ['C', 'Early', 'B', 'A']);
    for (const sort of ['dueDate', 'priority']) {
      await assertTitles(`sort=${sort}&order=asc`, ['Early', 'A', 'B', 'C']);
      await assertTitles(`sort=${sort}&order=desc`, ['A', 'B', 'C', 'Early']);
    }
  }
  await assertOrders();

  // Neither a later updatedAt nor values that change and come back may move a todo.
  setTime(LATER);
  for (const change of [{ description: 'Changed' }, { dueDate: null, priority: 'LOW' }, same]) {
    assert.equal((await send('PATCH', `/todos/${ids['A']}`, change)).status, 200);
  }
  await create(`/todos/${ids['B']}/subtasks`, { title: 'New' });
  await assertOrders();

  // A todo that joins a tie takes its place by creation order.
  assert.equal((await send('PATCH', `/todos/${ids['Early']}`, same)).status, 200);
  for (const sort of ['dueDate', 'priority']) {
    for (const order of ['asc', 'desc']) await assertTitles(`sort=${sort}&order=${order}`, ['A', 'B', 'Early', 'C']);
  }
});

test('AC5: pages hold the right todos and the total of all pages', async () => {
  const { send } = await setUp(numbered(5));
  const { data } = (await send('GET', '/todos')).body;
  assert.equal(data.length, 5);
  for (const [page, expected] of [[1, data.slice(0, 2)], [2, data.slice(2, 4)], [3, data.slice(4)]]) {
    const result = await send('GET', `/todos?limit=2&page=${page}`);
    assert.deepEqual(result, { status: 200, body: { data: expected, total: 5, page, limit: 2 } });
  }
  const exact = await send('GET', '/todos?limit=5');
  assert.deepEqual(exact.body, { data, total: 5, page: 1, limit: 5 });
});

test('AC5: a page past the end returns an empty list with the same total', async () => {
  const { send } = await setUp(numbered(5));
  for (const [page, limit] of [[4, 2], [2, 5], [999_999_999_999_999, 100]]) {
    const result = await send('GET', `/todos?page=${page}&limit=${limit}`);
    assert.deepEqual(result, { status: 200, body: { data: [], total: 5, page, limit } });
  }
});

test('AC5: the default page size is 20 and the limit can be 1 to 100', async () => {
  const { send, create } = await setUp(numbered(21));
  const titles = ({ body }: Result) => body.data.map((todo: Fields) => todo.title);
  const expected = (from: number, to: number) => numbered(to).slice(from - 1).map((todo) => todo.title);

  const first = await send('GET', '/todos');
  assert.deepEqual({ ...first.body, data: titles(first) }, { data: expected(1, 20), total: 21, page: 1, limit: 20 });
  assert.deepEqual(titles(await send('GET', '/todos?page=2')), ['T21']);

  for (let n = 22; n <= 101; n += 1) await create('/todos', { title: `T${n}` });
  for (const limit of [1, 100]) {
    const result = await send('GET', `/todos?limit=${limit}`);
    assert.equal(result.status, 200);
    assert.deepEqual({ ...result.body, data: titles(result) }, { data: expected(1, limit), total: 101, page: 1, limit });
  }
  assert.deepEqual(titles(await send('GET', '/todos?limit=100&page=2')), ['T101']);
});

test('AC5: sorted pages neither repeat nor skip tied todos', async () => {
  const { send } = await setUp(numbered(7));
  for (const sort of ['createdAt', 'dueDate', 'priority']) {
    for (const order of ['asc', 'desc']) {
      const all = (await send('GET', `/todos?sort=${sort}&order=${order}`)).body.data;
      const paged: unknown[] = [];
      for (const page of [1, 2, 3]) {
        paged.push(...(await send('GET', `/todos?sort=${sort}&order=${order}&limit=3&page=${page}`)).body.data);
      }
      assert.equal(all.length, 7);
      assert.deepEqual(paged, all, `${sort} ${order}`);
    }
  }
});

test('AC5: filtered, sorted and paged lists hold each todo with its own subtasks', async () => {
  const match = { status: 'TODO', priority: 'HIGH' };
  const { ids, send, create } = await setUp([
    { title: 'Late', ...match, dueDate: '2026-12-31' },
    { title: 'Other', status: 'TODO', priority: 'LOW', dueDate: '2026-12-01' },
    { title: 'Early', ...match, dueDate: '2026-12-02' },
    { title: 'Bare', ...match },
  ]);
  // Added in turns, so subtask order alone cannot group them correctly.
  for (const [title, subtask, done] of [
    ['Early', 'E1', false], ['Late', 'L1', true], ['Other', 'O1', false], ['Early', 'E2', true], ['Late', 'L2', false],
  ] as const) {
    await create(`/todos/${ids[title]}/subtasks`, { title: subtask, done });
  }
  const read = async (title: string) => (await send('GET', `/todos/${ids[title]}`)).body;
  const [late, other, early, bare] = [await read('Late'), await read('Other'), await read('Early'), await read('Bare')];
  const summary = (todo: any) => todo.subtasks.map((subtask: any) => [subtask.title, subtask.done]);
  assert.deepEqual([late, early, bare].map(summary), [[['L1', true], ['L2', false]], [['E1', false], ['E2', true]], []]);

  const list = async (query: string) => (await send('GET', `/todos?${query}`)).body;
  const filters = 'status=TODO&priority=HIGH';
  assert.deepEqual(await list(filters), { data: [late, early, bare], total: 3, page: 1, limit: 20 });
  assert.deepEqual(await list('sort=dueDate&order=desc'), { data: [late, early, other, bare], total: 4, page: 1, limit: 20 });
  // The request in the ticket example.
  assert.deepEqual(await list(`${filters}&sort=dueDate&page=1&limit=10`), { data: [early, late, bare], total: 3, page: 1, limit: 10 });
  assert.deepEqual(await list(`${filters}&sort=dueDate&page=2&limit=1`), { data: [late], total: 3, page: 2, limit: 1 });
  assert.deepEqual(await list(`${filters}&sort=dueDate&page=3&limit=1`), { data: [bare], total: 3, page: 3, limit: 1 });
  assert.deepEqual(await list('order=desc&page=2&limit=2'), { data: [other, late], total: 4, page: 2, limit: 2 });
});

const invalidParameters: { name: string; values: string[]; message: string }[] = [
  { name: 'status', values: ['OPEN', '', 'TODO,DONE', 'TODO&status=DONE', 'TODO&status=TODO', '%20TODO'], message: INVALID_STATUS },
  { name: 'priority', values: ['URGENT', '', 'LOW,HIGH', 'LOW&priority=LOW', '1'], message: INVALID_PRIORITY },
  { name: 'overdue', values: ['yes', '1', 'TRUE', '', 'true&overdue=true'], message: INVALID_OVERDUE },
  { name: 'sort', values: ['title', 'duedate', '', 'toString', 'id;', 'dueDate&sort=dueDate'], message: INVALID_SORT },
  { name: 'order', values: ['up', 'DESC', '', 'asc&order=desc'], message: INVALID_ORDER },
  {
    name: 'page',
    values: ['0', '-1', '1.5', 'abc', '01', '1e1', '1000000000000000', '', '%201', '%2B1', '0x1', '1&page=2'],
    message: INVALID_PAGE,
  },
  { name: 'limit', values: ['0', '101', '-1', '1.5', 'abc', '', '010', '1e1', '1&limit=2'], message: INVALID_LIMIT },
];

test('AC6: every invalid value returns 400 with the message of its parameter', async () => {
  const { send } = await setUp(numbered(1));
  for (const { name, values, message } of invalidParameters) {
    for (const value of values) {
      assertError(await send('GET', `/todos?${name}=${value}`), 400, message, `${name}=${value}`);
    }
  }
  assert.equal((await send('GET', '/todos')).body.total, 1);
});

test('AC6: the first invalid parameter is reported, in the listed order', async () => {
  const { send } = await setUp();
  // Sent in the reverse of the order they are checked in.
  const invalid = invalidParameters.map(({ name, message }) => ({ parameter: `${name}=`, message }));
  while (invalid.length > 0) {
    const query = invalid.map(({ parameter }) => parameter).reverse().join('&');
    assertError(await send('GET', `/todos?${query}`), 400, invalid[0]!.message, query);
    invalid.shift();
  }
  assertError(await send('GET', '/todos?limit=0&sort=title&priority=URGENT'), 400, INVALID_PRIORITY);
});

test('AC6: an invalid value is reported even when the category is unknown', async () => {
  const { send } = await setUp();
  for (const categoryId of ['999', 'abc']) {
    assertError(await send('GET', `/todos?categoryId=${categoryId}&page=0`), 400, INVALID_PAGE);
  }
});

test('AC7: an unknown categoryId returns 200 and an empty list', async () => {
  const { send } = await setUp([{ title: 'A', categoryId: '1' }, { title: 'B' }], ['Work', 'Deleted']);
  assert.equal((await send('DELETE', '/categories/2')).status, 204);
  for (const id of ['999', '2', 'abc', '', '0', '-1', '01', '1.0', '%201', 'null', '9'.repeat(30), "1'%20OR%201=1"]) {
    assert.deepEqual(await send('GET', `/todos?categoryId=${id}`), EMPTY, id);
  }
  assert.deepEqual(await send('GET', '/todos?categoryId=abc&page=2&limit=5'), {
    status: 200,
    body: { data: [], total: 0, page: 2, limit: 5 },
  });
});

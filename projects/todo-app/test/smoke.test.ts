import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const serverFile = fileURLToPath(new URL('../src/server.ts', import.meta.url));

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, 'localhost');
  await once(probe, 'listening');
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

async function stop(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, 'exit');
  server.kill();
  await exited;
}

test('AC1 AC6: the real server answers requests and keeps its data after a restart', { timeout: 30_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'todo-app-'));
  const port = await freePort();
  const url = `http://localhost:${port}`;
  let server: ChildProcess | undefined;
  t.after(async () => {
    if (server) await stop(server);
    rmSync(folder, { recursive: true, force: true });
  });

  async function start(): Promise<ChildProcess> {
    server = spawn(process.execPath, [serverFile], {
      env: { ...process.env, PORT: String(port), DB_FILE: join(folder, 'data', 'todo.db') },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    while (server.exitCode === null) {
      try {
        await fetch(`${url}/todos`);
        return server;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    throw new Error(`The server stopped with exit code ${server.exitCode}`);
  }

  function request(method: string, path: string, body?: object): Promise<Response> {
    return fetch(url + path, { method, body: body && JSON.stringify(body) });
  }

  async function post(path: string, body: object) {
    const response = await request('POST', path, body);
    assert.equal(response.status, 201);
    return (await response.json()) as { id: string; subtasks: { id: string }[] };
  }

  const first = await start();
  const category = await post('/categories', { name: 'Work' });
  const created = await post('/todos', { title: 'Prepare demo', categoryId: category.id });
  const withSubtask = await post(`/todos/${created.id}/subtasks`, { title: 'Write slides' });
  const subtaskUrl = `/todos/${created.id}/subtasks/${withSubtask.subtasks[0]?.id}`;
  assert.equal((await request('PATCH', subtaskUrl, { done: true })).status, 200);
  const changed = await request('PATCH', `/todos/${created.id}`, { priority: 'HIGH' });
  assert.equal(changed.status, 200);
  const todo = await changed.json();
  const read = await request('GET', `/todos/${created.id}`);
  assert.equal(read.status, 200);
  assert.deepEqual(await read.json(), todo);

  // Deleted items must stay deleted after the restart.
  const extraCategory = await post('/categories', { name: 'Extra' });
  const extraTodo = await post('/todos', { title: 'Extra' });
  const extraSubtask = await post(`/todos/${extraTodo.id}/subtasks`, { title: 'Extra' });
  const extraUrl = `/todos/${extraTodo.id}`;

  // Filters, search, sorting and paging leave out the extra todo.
  const filtered = await request('GET', '/todos?status=todo&priority=high&search=DEMO&sort=dueDate&order=desc&page=1&limit=10');
  assert.equal(filtered.status, 200);
  assert.deepEqual(await filtered.json(), { data: [todo], total: 1, page: 1, limit: 10 });
  const invalid = await request('GET', '/todos?limit=101');
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'Invalid limit. Use a number from 1 to 100' });

  for (const path of [`${extraUrl}/subtasks/${extraSubtask.subtasks[0]?.id}`, extraUrl, `/categories/${extraCategory.id}`]) {
    assert.equal((await request('DELETE', path)).status, 204);
  }

  await stop(first);
  await start();

  const categories = await fetch(`${url}/categories`);
  assert.equal(categories.status, 200);
  assert.deepEqual(await categories.json(), { data: [category] });
  const todos = await fetch(`${url}/todos`);
  assert.equal(todos.status, 200);
  assert.deepEqual(await todos.json(), { data: [todo], total: 1, page: 1, limit: 20 });
});

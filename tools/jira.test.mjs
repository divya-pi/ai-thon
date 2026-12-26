import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const text = (value) => ({ type: 'text', text: value });
const paragraph = (...content) => ({ type: 'paragraph', content });
const doc = (...content) => ({ type: 'doc', version: 1, content });
const project = { id: '10001', key: 'ABC', name: 'Todo App' };
const issue = {
  key: 'ABC-12',
  names: { customfield_1: 'Acceptance Criteria', customfield_2: 'Sprint' },
  fields: {
    summary: 'Add search',
    status: { name: 'To Do' },
    labels: ['aithon'],
    description: doc(
      paragraph(text('RULES'), { type: 'hardBreak' }, text('{"error": "<message>"}')),
      { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph(text('title: required'))] }] },
      { type: 'orderedList', attrs: { order: 3 }, content: [{ type: 'listItem', content: [paragraph(text('third'))] }] },
    ),
    customfield_1: doc(paragraph(text('AC1. Works'))),
    customfield_2: 'hidden',
  },
};

const requests = [];
const routes = {
  '/rest/api/3/project/10001': project,
  '/rest/api/3/project/ABC': project,
  '/rest/api/3/project/search': { values: [project, { id: '2', key: 'OLD', name: 'Todo App Old' }] },
  '/rest/api/3/search/jql': { issues: [issue] },
  '/rest/api/3/issue/ABC-12': issue,
  '/rest/api/3/issue/ABC-12/comment': {
    total: 2,
    comments: [
      { created: '2026-01-02', body: doc(paragraph(text('newer'))) },
      { created: '2026-01-01', body: doc(paragraph(text('older'))) },
    ],
  },
};
const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const url = new URL(req.url, 'http://localhost');
  requests.push({ method: req.method, path: url.pathname, query: url.searchParams, body });
  const allowed = req.headers.authorization === `Basic ${Buffer.from('me@example.com:secret').toString('base64')}`;
  const found = routes[url.pathname];
  res.writeHead(allowed ? (found ? 200 : 404) : 401, { 'content-type': 'application/json' });
  res.end(JSON.stringify(found ?? {}));
});
before(() => new Promise((done) => server.listen(0, '127.0.0.1', done)));
after(() => server.close());

function jira(args, { input = '', env = {} } = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(import.meta.dirname, 'jira.mjs'), ...args], {
      env: {
        ...process.env,
        JIRA_BASE_URL: `http://127.0.0.1:${server.address().port}/`,
        JIRA_EMAIL: 'me@example.com',
        JIRA_API_TOKEN: 'secret',
        ...env,
      },
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => done({ code, output: output.trim() }));
    child.stdin.end(input);
  });
}

test('finds a ticket from a key, or a project name, ID or key with a number', async () => {
  for (const input of ['abc-12', 'todo app 12', 'Todo App-12', '10001 12', '10001-12', 'ABC 12']) {
    assert.deepEqual(await jira(['find', input]), { code: 0, output: 'TICKET ABC-12: Add search' }, input);
  }
});

test('lists open tickets for a project name, ID or key', async () => {
  for (const input of ['Todo App', '10001', 'ABC']) {
    const { output } = await jira(['find', input]);
    assert.equal(output, 'PROJECT ABC: Todo App\nABC-12  Add search (To Do)', input);
  }
});

test('reports an unknown project or ticket', async () => {
  assert.deepEqual(await jira(['find', 'Nothing 4']), { code: 1, output: 'No Jira project matches "Nothing".' });
  assert.equal((await jira(['get', 'ABC-99'])).code, 1);
});

test('prints the ticket text exactly, with criteria and comments in order', async () => {
  const { output } = await jira(['get', 'ABC-12']);
  assert.ok(output.includes('RULES\n{"error": "<message>"}\n\n- title: required\n\n3. third'));
  assert.ok(output.includes('## Acceptance Criteria\n\nAC1. Works'));
  assert.ok(!output.includes('hidden'));
  assert.ok(output.indexOf('older') < output.indexOf('newer'));
});

test('posts a comment from standard input', async () => {
  const { code } = await jira(['comment', 'ABC-12'], { input: 'Line 1\nLine 2\n\nEnd\n' });
  const { method, body } = requests.at(-1);
  assert.equal(code, 0);
  assert.equal(method, 'POST');
  assert.deepEqual(
    JSON.parse(body).body,
    doc(paragraph(text('Line 1'), { type: 'hardBreak' }, text('Line 2')), paragraph(text('End'))),
  );
});

test('explains missing settings, a bad login and an unsafe site address', async () => {
  assert.match((await jira(['get', 'ABC-12'], { env: { JIRA_EMAIL: ' ' } })).output, /^Missing JIRA_EMAIL\./);
  const denied = await jira(['get', 'ABC-12'], { env: { JIRA_API_TOKEN: 'wrong-token' } });
  assert.match(denied.output, /rejected the login/);
  assert.ok(!denied.output.includes('wrong-token'));
  assert.match((await jira(['get', 'ABC-12'], { env: { JIRA_BASE_URL: 'http://example.com' } })).output, /https/);
});

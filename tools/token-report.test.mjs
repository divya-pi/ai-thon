import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const config = mkdtempSync(join(tmpdir(), 'token-report-'));
const at = (minute) => `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;

const user = (minute, content) => ({ type: 'user', timestamp: at(minute), cwd: root, message: { content } });
const reply = (minute, id, output, extra = {}) => ({
  type: 'assistant',
  timestamp: at(minute),
  cwd: root,
  gitBranch: 'main',
  message: {
    id,
    model: 'model-a',
    content: [],
    usage: { input_tokens: 1, output_tokens: output, cache_creation_input_tokens: 10, cache_read_input_tokens: 100 },
  },
  ...extra,
});

function writeLog(path, entries) {
  mkdirSync(resolve(path, '..'), { recursive: true });
  writeFileSync(path, `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n{"cut off`);
}

function report(...args) {
  const result = spawnSync(process.execPath, [join(root, 'tools/token-report.mjs'), '--json', ...args], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: config },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const totals = (rows, label) => Object.fromEntries(rows.map((row) => [label(row), row.total]));

before(() => {
  const folder = join(config, 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'));
  writeLog(join(folder, 's1.jsonl'), [
    user(0, 'Please explain /build-ticket ABC-9'),
    reply(1, 'm1', 5),
    user(2, '<command-name>/build-ticket</command-name>\n<command-args>abc-1</command-args>'),
    reply(3, 'm2', 2),
    reply(3, 'm2', 7),
    user(10, [{ type: 'text', text: '/build-ticket ABC-2' }]),
    reply(11, 'm3', 9),
  ]);
  writeLog(join(folder, 's1/subagents/agent-x.jsonl'), [reply(4, 'm4', 20), reply(12, 'm5', 30)]);
  writeFileSync(join(folder, 's1/subagents/agent-x.meta.json'), '{"agentType":"analyst"}');
  writeLog(join(folder, 's2.jsonl'), [reply(20, 'm6', 1, { gitBranch: 'ABC-1' }), reply(20, 'm3', 9)]);
  writeLog(join(folder, 's4.jsonl'), [
    user(30, '/build-ticket Todo App 3'),
    reply(31, 'm8', 4),
    reply(32, 'm9', 6, { gitBranch: 'ABC-3' }),
  ]);
  writeLog(join(config, 'projects', 'other', 's3.jsonl'), [reply(1, 'm7', 1000, { cwd: '/other' })]);
});
after(() => rmSync(config, { recursive: true }));

test('splits usage by ticket and counts repeated replies once', () => {
  assert.deepEqual(totals(report().byTicket, (row) => row.ticket), {
    'ABC-1': 118 + 131 + 112,
    'ABC-2': 120 + 141,
    'ABC-3': 115 + 117,
    '(no ticket)': 116,
  });
});

test('splits each ticket by agent', () => {
  assert.deepEqual(totals(report('--ticket', 'abc-1').byTicketAndAgent, (row) => `${row.ticket} ${row.agent}`), {
    'ABC-1 main session': 118 + 112,
    'ABC-1 analyst': 131,
  });
});

test('filters by time', () => {
  assert.equal(report('--since', at(3), '--until', at(4)).total.total, 118 + 131);
});

test('reads other projects only with --all', () => {
  assert.equal(report('--all').total.total - report().total.total, 1111);
});

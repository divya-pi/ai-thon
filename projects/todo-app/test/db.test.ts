import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';

/** A copy of the first migration, as released. Never update it. */
const VERSION_1 = `
  CREATE TABLE categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL
  );
  CREATE UNIQUE INDEX categories_name_key ON categories (name_key);

  CREATE TABLE todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL,
    priority TEXT NOT NULL,
    due_date TEXT,
    category_id INTEGER REFERENCES categories (id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX todos_category_id ON todos (category_id);

  CREATE TABLE subtasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    todo_id INTEGER NOT NULL REFERENCES todos (id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    done INTEGER NOT NULL
  );
  CREATE INDEX subtasks_todo_id ON subtasks (todo_id);
  PRAGMA user_version = 1;
`;

const ROWS = `
  INSERT INTO categories VALUES (3, 'Work', 'work');
  INSERT INTO todos VALUES
    (2, 'Old', NULL, 'TODO', 'LOW', NULL, NULL, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
    (5, 'Prepare demo', 'Text', 'IN_PROGRESS', 'HIGH', '2026-01-31', 3, '2026-01-02T00:00:00Z', '2026-01-03T00:00:00Z');
  INSERT INTO subtasks VALUES (4, 5, 'Write slides', 1), (7, 5, 'Rehearse', 0);
`;

const readRows = (db: DatabaseSync) =>
  ['categories', 'todos', 'subtasks', 'sqlite_sequence'].map((table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1`).all());
const version = (db: DatabaseSync) => db.prepare('PRAGMA user_version').get()?.user_version;

test('Task 1.1: a version 1 database file is upgraded with its rows unchanged', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'todo-app-'));
  const file = join(folder, 'todo.db');
  let db = new DatabaseSync(file);
  t.after(() => {
    if (db.isOpen) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  db.exec(VERSION_1);
  db.exec(ROWS);
  const before = readRows(db);
  assert.deepEqual(before.map((rows) => rows.length), [1, 2, 2, 3]);
  db.close();

  // The second time, the file is already up to date.
  for (const attempt of ['upgrade', 'reopen']) {
    db = openDatabase(file);
    assert.equal(version(db), 2, attempt);
    assert.deepEqual(readRows(db), before, attempt);
    const indexed = db
      .prepare("SELECT c.name FROM pragma_index_list('todos') AS i, pragma_index_info(i.name) AS c ORDER BY c.name")
      .all()
      .map((row) => row.name);
    assert.deepEqual(indexed, ['category_id', 'due_date', 'priority', 'status'], attempt);
    db.close();
  }

  db = openDatabase(file);
  const app = buildApp({ db, now: () => new Date('2026-12-26T05:00:00Z') });
  const response = await app.inject('/todos?status=in_progress&priority=high&categoryId=3&search=DEMO&overdue=true');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), {
    data: [
      {
        id: '5',
        title: 'Prepare demo',
        description: 'Text',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-01-31',
        categoryId: '3',
        subtasks: [{ id: '4', title: 'Write slides', done: true }, { id: '7', title: 'Rehearse', done: false }],
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-03T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 20,
  });
});

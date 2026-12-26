import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Append only. The position in this list is the schema version, so never edit an old entry.
const migrations = [
  `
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
  `,
  `
  CREATE INDEX todos_status ON todos (status);
  CREATE INDEX todos_priority ON todos (priority);
  CREATE INDEX todos_due_date ON todos (due_date);
  `,
];

export function openDatabase(file: string): DatabaseSync {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.function('lower_case', { deterministic: true }, (text) => lowerCase(String(text)));
  migrate(db);
  return db;
}

/** Lower-cases every language, unlike SQLite. In SQL it is lower_case(), which must not get NULL. */
export function lowerCase(text: string): string {
  // JavaScript writes a Greek sigma differently at the end of a word.
  return text.toLowerCase().replaceAll('ς', 'σ');
}

function migrate(db: DatabaseSync): void {
  const current = Number(db.prepare('PRAGMA user_version').get()?.user_version);
  migrations.slice(current).forEach((sql, index) => {
    transaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${current + index + 1}`);
    });
  });
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    // SQLite may already have rolled back, for example when the disk is full.
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

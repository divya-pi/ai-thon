import type { DatabaseSync } from 'node:sqlite';

export interface CategoryRow {
  id: number;
  name: string;
}

export type CategoryRepository = ReturnType<typeof createCategoryRepository>;

export function createCategoryRepository(db: DatabaseSync) {
  const insert = db.prepare('INSERT INTO categories (name, name_key) VALUES (?, ?)');
  const list = db.prepare('SELECT id, name FROM categories ORDER BY id');
  const existsById = db.prepare('SELECT 1 FROM categories WHERE id = ?');
  const existsByKey = db.prepare('SELECT 1 FROM categories WHERE name_key = ?');
  const usedByTodo = db.prepare('SELECT 1 FROM todos WHERE category_id = ? LIMIT 1');
  const remove = db.prepare('DELETE FROM categories WHERE id = ?');

  return {
    insert: (name: string, nameKey: string) => Number(insert.run(name, nameKey).lastInsertRowid),
    list: () => list.all() as unknown as CategoryRow[],
    exists: (id: number) => existsById.get(id) !== undefined,
    nameKeyExists: (nameKey: string) => existsByKey.get(nameKey) !== undefined,
    isInUse: (id: number) => usedByTodo.get(id) !== undefined,
    remove: (id: number) => void remove.run(id),
  };
}

import type { DatabaseSync } from 'node:sqlite';
import type { TodoFields } from './validation.ts';

export interface TodoRow extends TodoFields {
  id: number;
  createdAt: string;
  updatedAt: string;
}

export type TodoRepository = ReturnType<typeof createTodoRepository>;

const SELECT = `
  SELECT id, title, description, status, priority, due_date AS dueDate,
    category_id AS categoryId, created_at AS createdAt, updated_at AS updatedAt
  FROM todos`;

export function createTodoRepository(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO todos
      (title, description, status, priority, due_date, category_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const list = db.prepare(`${SELECT} ORDER BY id`);
  const find = db.prepare(`${SELECT} WHERE id = ?`);
  const update = db.prepare(`
    UPDATE todos
    SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, category_id = ?,
      updated_at = ?
    WHERE id = ?`);
  const touch = db.prepare('UPDATE todos SET updated_at = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM todos WHERE id = ?');

  const values = (todo: TodoFields) =>
    [todo.title, todo.description, todo.status, todo.priority, todo.dueDate, todo.categoryId] as const;

  return {
    insert: (todo: TodoFields, time: string) =>
      Number(insert.run(...values(todo), time, time).lastInsertRowid),
    list: () => list.all() as unknown as TodoRow[],
    find: (id: number) => find.get(id) as unknown as TodoRow | undefined,
    update: (id: number, todo: TodoFields, time: string) => void update.run(...values(todo), time, id),
    touch: (id: number, time: string) => void touch.run(time, id),
    remove: (id: number) => void remove.run(id),
  };
}

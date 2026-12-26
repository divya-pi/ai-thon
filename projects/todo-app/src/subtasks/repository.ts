import type { DatabaseSync } from 'node:sqlite';

export interface SubtaskRow {
  id: number;
  todoId: number;
  title: string;
  /** 0 or 1, because SQLite has no boolean type. */
  done: number;
}

export type SubtaskRepository = ReturnType<typeof createSubtaskRepository>;

const SELECT = 'SELECT id, todo_id AS todoId, title, done FROM subtasks';

export function createSubtaskRepository(db: DatabaseSync) {
  const insert = db.prepare('INSERT INTO subtasks (todo_id, title, done) VALUES (?, ?, ?)');
  const listByTodos = db.prepare(
    `${SELECT} WHERE todo_id IN (SELECT value FROM json_each(?)) ORDER BY id`,
  );
  const listByTodo = db.prepare(`${SELECT} WHERE todo_id = ? ORDER BY id`);
  const find = db.prepare(`${SELECT} WHERE id = ? AND todo_id = ?`);
  const open = db.prepare('SELECT 1 FROM subtasks WHERE todo_id = ? AND done = 0 LIMIT 1');
  const update = db.prepare('UPDATE subtasks SET title = ?, done = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM subtasks WHERE id = ?');

  return {
    insert: (todoId: number, title: string, done: boolean) =>
      void insert.run(todoId, title, Number(done)),
    listByTodos: (todoIds: number[]) =>
      listByTodos.all(JSON.stringify(todoIds)) as unknown as SubtaskRow[],
    listByTodo: (todoId: number) => listByTodo.all(todoId) as unknown as SubtaskRow[],
    find: (id: number, todoId: number) => find.get(id, todoId) as unknown as SubtaskRow | undefined,
    hasOpen: (todoId: number) => open.get(todoId) !== undefined,
    update: (id: number, title: string, done: boolean) => void update.run(title, Number(done), id),
    remove: (id: number) => void remove.run(id),
  };
}

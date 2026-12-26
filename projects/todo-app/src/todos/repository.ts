import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { lowerCase } from '../db.ts';
import type { TodoQuery } from './query.ts';
import type { TodoFields } from './validation.ts';

export interface TodoRow extends TodoFields {
  id: number;
  createdAt: string;
  updatedAt: string;
}

/** A query whose category id could belong to a category. */
export interface ListQuery extends TodoQuery {
  categoryId: number | undefined;
}

export type TodoRepository = ReturnType<typeof createTodoRepository>;

const SELECT = `
  SELECT id, title, description, status, priority, due_date AS dueDate,
    category_id AS categoryId, created_at AS createdAt, updated_at AS updatedAt
  FROM todos`;

const DIRECTIONS = { asc: 'ASC', desc: 'DESC' };
/** Goes before the direction. Ties stay in creation order, which is the order of the ids. */
const SORT_KEYS = {
  dueDate: 'due_date IS NULL, due_date',
  priority: "CASE priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END",
};

function orderBy({ sort, order }: ListQuery): string {
  const direction = DIRECTIONS[order];
  return sort === 'createdAt' ? `id ${direction}` : `${SORT_KEYS[sort]} ${direction}, id ASC`;
}

/** Builds the conditions from fixed text, with every value bound. */
function filter({ status, priority, categoryId, search, overdue }: ListQuery, today: string) {
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  function add(condition: string, ...values: (string | number)[]): void {
    conditions.push(condition);
    params.push(...values);
  }

  if (status !== undefined) add('status = ?', status);
  if (priority !== undefined) add('priority = ?', priority);
  if (categoryId !== undefined) add('category_id = ?', categoryId);
  if (overdue) add("due_date < ? AND status <> 'DONE'", today);
  if (search !== '') {
    const text = lowerCase(search);
    add("(instr(lower_case(title), ?) OR instr(lower_case(coalesce(description, '')), ?))", text, text);
  }
  return { where: conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`, params };
}

export function createTodoRepository(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO todos
      (title, description, status, priority, due_date, category_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const find = db.prepare(`${SELECT} WHERE id = ?`);
  const update = db.prepare(`
    UPDATE todos
    SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, category_id = ?,
      updated_at = ?
    WHERE id = ?`);
  const touch = db.prepare('UPDATE todos SET updated_at = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM todos WHERE id = ?');

  // Holds one statement for each combination of filters and sorting, so it stays small.
  const statements = new Map<string, StatementSync>();
  function prepare(sql: string): StatementSync {
    const statement = statements.get(sql) ?? db.prepare(sql);
    statements.set(sql, statement);
    return statement;
  }

  const values = (todo: TodoFields) =>
    [todo.title, todo.description, todo.status, todo.priority, todo.dueDate, todo.categoryId] as const;

  return {
    insert: (todo: TodoFields, time: string) =>
      Number(insert.run(...values(todo), time, time).lastInsertRowid),
    /** Returns one page of the matching todos and the number of matches on all pages. */
    list(query: ListQuery, today: string) {
      const { where, params } = filter(query, today);
      const count = prepare(`SELECT count(*) AS total FROM todos ${where}`).get(...params);
      const rows = prepare(`${SELECT} ${where} ORDER BY ${orderBy(query)} LIMIT ? OFFSET ?`)
        .all(...params, query.limit, (query.page - 1) * query.limit);
      return { rows: rows as unknown as TodoRow[], total: Number(count?.total) };
    },
    find: (id: number) => find.get(id) as unknown as TodoRow | undefined,
    update: (id: number, todo: TodoFields, time: string) => void update.run(...values(todo), time, id),
    touch: (id: number, time: string) => void touch.run(time, id),
    remove: (id: number) => void remove.run(id),
  };
}

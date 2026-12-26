import type { CategoryRepository } from '../categories/repository.ts';
import { AppError } from '../errors.ts';
import type { SubtaskRepository, SubtaskRow } from '../subtasks/repository.ts';
import { parseId } from '../validation.ts';
import type { Body } from '../validation.ts';
import type { TodoQuery } from './query.ts';
import type { TodoRepository, TodoRow } from './repository.ts';
import { parseNewTodo, parseTodoFields, unknownCategory } from './validation.ts';
import type { TodoFields } from './validation.ts';

interface Dependencies {
  todos: TodoRepository;
  subtasks: SubtaskRepository;
  categories: CategoryRepository;
  timestamp: () => string;
}

export type TodoService = ReturnType<typeof createTodoService>;

function toTodo(row: TodoRow, subtasks: SubtaskRow[]) {
  return {
    id: String(row.id),
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: row.dueDate,
    categoryId: row.categoryId === null ? null : String(row.categoryId),
    subtasks: subtasks.map(({ id, title, done }) => ({ id: String(id), title, done: done === 1 })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createTodoService({ todos, subtasks, categories, timestamp }: Dependencies) {
  function find(rawId: string): TodoRow {
    const id = parseId(rawId);
    const row = id === null ? undefined : todos.find(id);
    if (row === undefined) throw new AppError(404, 'Todo not found');
    return row;
  }

  function get(rawId: string) {
    const row = find(rawId);
    return toTodo(row, subtasks.listByTodo(row.id));
  }

  function checkCategory({ categoryId }: Partial<TodoFields>): void {
    if (typeof categoryId === 'number' && !categories.exists(categoryId)) throw unknownCategory();
  }

  return {
    find,
    get,

    create(body: Body) {
      const fields = parseNewTodo(body);
      checkCategory(fields);
      return get(String(todos.insert(fields, timestamp())));
    },

    list(query: TodoQuery) {
      const { categoryId, page, limit } = query;
      if (categoryId === null) return { data: [], total: 0, page, limit };
      const today = timestamp().slice(0, 10);
      const { rows, total } = todos.list({ ...query, categoryId }, today);
      const byTodo = Map.groupBy(
        subtasks.listByTodos(rows.map((row) => row.id)),
        (subtask) => subtask.todoId,
      );
      return { data: rows.map((row) => toTodo(row, byTodo.get(row.id) ?? [])), total, page, limit };
    },

    change(rawId: string, body: Body) {
      const row = find(rawId);
      const fields = parseTodoFields(body);
      checkCategory(fields);
      if (fields.status === 'DONE' && subtasks.hasOpen(row.id)) {
        throw new AppError(409, 'Complete all subtasks first');
      }
      todos.update(row.id, { ...row, ...fields }, timestamp());
      return get(rawId);
    },

    remove(rawId: string) {
      todos.remove(find(rawId).id);
    },
  };
}

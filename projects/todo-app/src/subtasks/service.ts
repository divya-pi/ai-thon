import type { DatabaseSync } from 'node:sqlite';
import { transaction } from '../db.ts';
import { AppError } from '../errors.ts';
import type { TodoRepository } from '../todos/repository.ts';
import type { TodoService } from '../todos/service.ts';
import { parseId } from '../validation.ts';
import type { Body } from '../validation.ts';
import type { SubtaskRepository, SubtaskRow } from './repository.ts';
import { parseNewSubtask, parseSubtaskFields } from './validation.ts';

interface Dependencies {
  db: DatabaseSync;
  todos: TodoRepository;
  subtasks: SubtaskRepository;
  todoService: TodoService;
  timestamp: () => string;
}

export type SubtaskService = ReturnType<typeof createSubtaskService>;

export function createSubtaskService({ db, todos, subtasks, todoService, timestamp }: Dependencies) {
  function find(rawId: string, todoId: number): SubtaskRow {
    const id = parseId(rawId);
    const row = id === null ? undefined : subtasks.find(id, todoId);
    if (row === undefined) throw new AppError(404, 'Subtask not found');
    return row;
  }

  /** Saves a subtask change together with the todo's new updatedAt. */
  function save(todoId: number, write: () => void): void {
    transaction(db, () => {
      write();
      todos.touch(todoId, timestamp());
    });
  }

  const alreadyDone = () => new AppError(409, 'Todo is already done');

  return {
    create(rawTodoId: string, body: Body) {
      const todo = todoService.find(rawTodoId);
      const { title, done } = parseNewSubtask(body);
      if (todo.status === 'DONE') throw alreadyDone();
      save(todo.id, () => subtasks.insert(todo.id, title, done));
      return todoService.get(rawTodoId);
    },

    change(rawTodoId: string, rawId: string, body: Body) {
      const todo = todoService.find(rawTodoId);
      const subtask = find(rawId, todo.id);
      const { title = subtask.title, done = subtask.done === 1 } = parseSubtaskFields(body);
      if (todo.status === 'DONE' && !done) throw alreadyDone();
      save(todo.id, () => subtasks.update(subtask.id, title, done));
      return todoService.get(rawTodoId);
    },

    remove(rawTodoId: string, rawId: string) {
      const todo = todoService.find(rawTodoId);
      const subtask = find(rawId, todo.id);
      save(todo.id, () => subtasks.remove(subtask.id));
    },
  };
}

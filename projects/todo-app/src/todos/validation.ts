import { AppError } from '../errors.ts';
import { invalidBody, parseId, parseTitle } from '../validation.ts';
import type { Body } from '../validation.ts';

export const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export interface TodoFields {
  title: string;
  description: string | null;
  status: Status;
  priority: Priority;
  dueDate: string | null;
  categoryId: number | null;
}

export const unknownCategory = () => new AppError(400, 'Category does not exist');

/** Checks the fields that were sent, in the order the spec lists them. */
export function parseTodoFields(body: Body): Partial<TodoFields> {
  const fields: Partial<TodoFields> = {};
  if (body.title !== undefined) fields.title = parseTitle(body.title);
  if (body.description !== undefined) fields.description = parseDescription(body.description);
  if (body.status !== undefined) fields.status = parseChoice('status', STATUSES, body.status);
  if (body.priority !== undefined) fields.priority = parseChoice('priority', PRIORITIES, body.priority);
  if (body.dueDate !== undefined) fields.dueDate = parseDueDate(body.dueDate);
  if (body.categoryId !== undefined) fields.categoryId = parseCategoryId(body.categoryId);
  return fields;
}

export function parseNewTodo(body: Body): TodoFields {
  return {
    title: parseTitle(body.title),
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    dueDate: null,
    categoryId: null,
    ...parseTodoFields(body),
  };
}

function parseDescription(value: unknown): string | null {
  if (value !== null && typeof value !== 'string') throw invalidBody();
  return value;
}

export function parseChoice<T extends string>(field: string, allowed: readonly T[], value: unknown): T {
  const choice = allowed.find((item) => item === value);
  if (choice === undefined) {
    throw new AppError(400, `Invalid ${field}. Allowed values: ${allowed.join(', ')}`);
  }
  return choice;
}

function parseDueDate(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !isCalendarDate(value)) {
    throw new AppError(400, 'Invalid due date. Use YYYY-MM-DD');
  }
  return value;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Date turns 30 February into 2 March, so compare it with what was sent.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function parseCategoryId(value: unknown): number | null {
  if (value === null) return null;
  const id = parseId(value);
  if (id === null) throw unknownCategory();
  return id;
}

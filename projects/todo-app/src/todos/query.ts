import { AppError } from '../errors.ts';
import { parseId } from '../validation.ts';
import { parseChoice, PRIORITIES, STATUSES } from './validation.ts';
import type { Priority, Status } from './validation.ts';

const SORTS = ['createdAt', 'dueDate', 'priority'] as const;
const ORDERS = ['asc', 'desc'] as const;

/** Each value is a string, or an array when the parameter was sent more than once. */
export type RawQuery = Record<string, unknown>;

export interface TodoQuery {
  status: Status | undefined;
  priority: Priority | undefined;
  overdue: boolean;
  sort: (typeof SORTS)[number];
  order: (typeof ORDERS)[number];
  page: number;
  limit: number;
  /** Null when the value sent cannot be the id of any category. */
  categoryId: number | null | undefined;
  /** Empty when there is no search. */
  search: string;
}

/** Checks the parameters in the order the spec lists them. */
export function parseTodoQuery(raw: RawQuery): TodoQuery {
  const { status, priority, overdue = 'false', sort = 'createdAt', order = 'asc', page = '1', limit = '20' } = raw;
  const categoryId = lastValue(raw.categoryId);
  return {
    status: status === undefined ? undefined : parseChoice('status', STATUSES, upperCase(status)),
    priority: priority === undefined ? undefined : parseChoice('priority', PRIORITIES, upperCase(priority)),
    overdue: parseChoice('overdue', ['true', 'false'], overdue) === 'true',
    sort: parseChoice('sort', SORTS, sort),
    order: parseChoice('order', ORDERS, order),
    page: parseNumber(page, Infinity, 'Invalid page. Use a number from 1'),
    limit: parseNumber(limit, 100, 'Invalid limit. Use a number from 1 to 100'),
    categoryId: categoryId === undefined ? undefined : parseId(categoryId),
    search: String(lastValue(raw.search) ?? '').trim(),
  };
}

const lastValue = (value: unknown): unknown => (Array.isArray(value) ? value.at(-1) : value);

/** Changes English letters only, because toUpperCase also turns letters such as "ı" into "I". */
function upperCase(value: unknown): unknown {
  return typeof value === 'string' ? value.replace(/[a-z]/g, (letter) => letter.toUpperCase()) : value;
}

function parseNumber(value: unknown, max: number, message: string): number {
  // Page numbers follow the same format as ids.
  const number = parseId(value);
  if (number === null || number > max) throw new AppError(400, message);
  return number;
}

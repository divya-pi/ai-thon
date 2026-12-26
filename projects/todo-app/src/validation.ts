import { AppError } from './errors.ts';

export type Body = Record<string, unknown>;

export const invalidBody = () => new AppError(400, 'Invalid request body');

export function parseBody(raw: unknown): Body {
  let body: unknown;
  try {
    body = JSON.parse(raw as string);
  } catch {
    throw invalidBody();
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalidBody();
  return body as Body;
}

/** Returns null when the value cannot be the id of any record. */
export function parseId(value: unknown): number | null {
  return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
}

/** The title rule shared by todos and subtasks. */
export function parseTitle(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : '';
  if (title === '') throw new AppError(400, 'Title is required');
  // Spreading counts characters, so an emoji is one and not two.
  if ([...title].length > 100) throw new AppError(400, 'Title must be 100 characters or less');
  return title;
}

import { invalidBody, parseTitle } from '../validation.ts';
import type { Body } from '../validation.ts';

export interface SubtaskFields {
  title: string;
  done: boolean;
}

/** Checks the fields that were sent, in the order the spec lists them. */
export function parseSubtaskFields(body: Body): Partial<SubtaskFields> {
  const fields: Partial<SubtaskFields> = {};
  if (body.title !== undefined) fields.title = parseTitle(body.title);
  if (body.done !== undefined) {
    if (typeof body.done !== 'boolean') throw invalidBody();
    fields.done = body.done;
  }
  return fields;
}

export function parseNewSubtask(body: Body): SubtaskFields {
  return { title: parseTitle(body.title), done: false, ...parseSubtaskFields(body) };
}

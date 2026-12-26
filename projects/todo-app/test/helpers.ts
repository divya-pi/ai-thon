import type { FastifyInstance } from 'fastify';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';

export type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface Result {
  status: number;
  /** Parsed JSON, or undefined when the response has no body. */
  body: any;
}

/** Builds an app on a fresh in-memory database, with a clock that only moves when told to. */
export function createTestApp(startTime = '2026-12-26T05:00:00Z') {
  let time = startTime;
  const db = openDatabase(':memory:');
  const app = buildApp({ db, now: () => new Date(time) });
  return {
    app,
    db,
    setTime(next: string) {
      time = next;
    },
    ...createClient(app),
  };
}

function createClient(app: FastifyInstance) {
  /** Sends a request. A string body is sent as it is; anything else is sent as JSON. */
  async function send(method: Method, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Result> {
    const payload = body === undefined || typeof body === 'string' ? body : JSON.stringify(body);
    const response = await app.inject({ method, url, payload, headers });
    return { status: response.statusCode, body: response.payload === '' ? undefined : response.json() };
  }

  /** Creates something through the API and returns the response body. */
  async function create(url: string, body: unknown): Promise<any> {
    const result = await send('POST', url, body);
    assert.equal(result.status, 201, JSON.stringify(result.body));
    return result.body;
  }

  return { send, create };
}

/** Asserts the status and the whole error body. */
export function assertError(result: Result, status: number, message: string, note?: string): void {
  assert.deepEqual(result, { status, body: { error: message } }, note);
}

import Fastify from 'fastify';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import { createCategoryRepository } from './categories/repository.ts';
import { registerCategoryRoutes } from './categories/routes.ts';
import { createCategoryService } from './categories/service.ts';
import { AppError } from './errors.ts';
import { createSubtaskRepository } from './subtasks/repository.ts';
import { registerSubtaskRoutes } from './subtasks/routes.ts';
import { createSubtaskService } from './subtasks/service.ts';
import { createTodoRepository } from './todos/repository.ts';
import { registerTodoRoutes } from './todos/routes.ts';
import { createTodoService } from './todos/service.ts';
import { invalidBody } from './validation.ts';

export interface AppOptions {
  db: DatabaseSync;
  now: () => Date;
}

export function buildApp({ db, now }: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: { level: 'error' },
    // Long ids must reach the handlers, which answer "Todo not found" and so on.
    routerOptions: { maxParamLength: 16_384 },
    // Malformed URLs fail before routing, so the error handler below never sees them.
    frameworkErrors: (_error, _request, reply: FastifyReply) => {
      reply.code(404).send({ error: 'Not found' });
    },
  });

  acceptAnyContentType(app);
  app.setNotFoundHandler(() => {
    throw new AppError(404, 'Not found');
  });
  app.setErrorHandler((error, request, reply) => {
    const { status, message } = toAppError(error);
    if (status === 500) request.log.error(error);
    reply.code(status).send({ error: message });
  });

  const timestamp = () => now().toISOString().replace(/\.\d+Z$/, 'Z');
  const categories = createCategoryRepository(db);
  const todos = createTodoRepository(db);
  const subtasks = createSubtaskRepository(db);
  const todoService = createTodoService({ todos, subtasks, categories, timestamp });

  registerCategoryRoutes(app, createCategoryService(categories));
  registerTodoRoutes(app, todoService);
  registerSubtaskRoutes(app, createSubtaskService({ db, todos, subtasks, todoService, timestamp }));
  return app;
}

/** Hands POST and PATCH bodies to the routes as text; parseBody reads them as JSON. */
function acceptAnyContentType(app: FastifyInstance): void {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'string' }, (_request, body, done) => done(null, body));
  app.addHook('onRequest', async ({ method, headers }) => {
    // Fastify rejects a malformed content type before any parser runs.
    delete headers['content-type'];
    if (method === 'POST' || method === 'PATCH') return;
    // Without these headers Fastify does not read the body, so it is ignored.
    delete headers['content-length'];
    delete headers['transfer-encoding'];
  });
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  // FST_ERR_CTP_* are Fastify's body errors, such as a body that is too large.
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && code.startsWith('FST_ERR_CTP_')) return invalidBody();
  return new AppError(500, 'Internal server error');
}

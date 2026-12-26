import type { FastifyInstance } from 'fastify';
import { parseBody } from '../validation.ts';
import { parseTodoQuery } from './query.ts';
import type { RawQuery } from './query.ts';
import type { TodoService } from './service.ts';

interface ById {
  Params: { id: string };
}

export function registerTodoRoutes(app: FastifyInstance, todos: TodoService): void {
  app.post('/todos', async (request, reply) => {
    reply.code(201);
    return todos.create(parseBody(request.body));
  });

  app.get<{ Querystring: RawQuery }>('/todos', async (request) => todos.list(parseTodoQuery(request.query)));

  app.get<ById>('/todos/:id', async (request) => todos.get(request.params.id));

  app.patch<ById>('/todos/:id', async (request) =>
    todos.change(request.params.id, parseBody(request.body)),
  );

  app.delete<ById>('/todos/:id', async (request, reply) => {
    todos.remove(request.params.id);
    return reply.code(204).send();
  });
}

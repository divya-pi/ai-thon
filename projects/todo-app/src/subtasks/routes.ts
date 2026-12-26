import type { FastifyInstance } from 'fastify';
import { parseBody } from '../validation.ts';
import type { SubtaskService } from './service.ts';

interface ById {
  Params: { id: string; subtaskId: string };
}

export function registerSubtaskRoutes(app: FastifyInstance, subtasks: SubtaskService): void {
  app.post<{ Params: { id: string } }>('/todos/:id/subtasks', async (request, reply) => {
    reply.code(201);
    return subtasks.create(request.params.id, parseBody(request.body));
  });

  app.patch<ById>('/todos/:id/subtasks/:subtaskId', async (request) =>
    subtasks.change(request.params.id, request.params.subtaskId, parseBody(request.body)),
  );

  app.delete<ById>('/todos/:id/subtasks/:subtaskId', async (request, reply) => {
    subtasks.remove(request.params.id, request.params.subtaskId);
    return reply.code(204).send();
  });
}

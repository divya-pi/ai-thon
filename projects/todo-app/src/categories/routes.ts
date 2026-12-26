import type { FastifyInstance } from 'fastify';
import { parseBody } from '../validation.ts';
import type { CategoryService } from './service.ts';

export function registerCategoryRoutes(app: FastifyInstance, categories: CategoryService): void {
  app.post('/categories', async (request, reply) => {
    reply.code(201);
    return categories.create(parseBody(request.body));
  });

  app.get('/categories', async () => categories.list());

  app.delete<{ Params: { id: string } }>('/categories/:id', async (request, reply) => {
    categories.remove(request.params.id);
    return reply.code(204).send();
  });
}

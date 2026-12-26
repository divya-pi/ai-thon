import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { openDatabase } from './db.ts';

const port = Number(process.env.PORT || 8080);
const file = process.env.DB_FILE || fileURLToPath(new URL('../data/todo.db', import.meta.url));

const db = openDatabase(file);
const app = buildApp({ db, now: () => new Date() });
app.addHook('onClose', async () => db.close());

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ port });
console.log(`Listening on http://localhost:${port}`);

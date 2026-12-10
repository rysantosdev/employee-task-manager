import { createApp } from './app.js';
import { openTaskStore } from './database/tasks.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';
const store = openTaskStore(process.env.DATABASE_PATH);
const server = createApp(store).listen(port, host, () => {
  console.log(`Taskline listening on http://${host}:${server.address().port}`);
});

function shutdown() {
  server.close(() => store.close());
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

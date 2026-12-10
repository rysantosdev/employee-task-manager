import express from 'express';
import { fileURLToPath } from 'node:url';
import { apiError } from './middleware/errors.js';
import { taskRoutes } from './routes/tasks.js';

const clientDist = fileURLToPath(new URL('../client/dist/', import.meta.url));

export function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/tasks', express.json({ limit: '32kb', strict: false }), taskRoutes(store));
  app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.use(express.static(clientDist));
  app.use(apiError);
  return app;
}

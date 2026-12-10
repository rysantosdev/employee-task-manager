import { Router } from 'express';
import { validateTask } from '../middleware/validate-task.js';

export function taskRoutes(store) {
  const router = Router();
  const notFound = (res) => res.status(404).json({ error: 'Task not found.' });

  router.param('id', (req, res, next, value) => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) {
      return res.status(400).json({ error: 'Use a positive integer task ID.' });
    }
    req.taskId = id;
    next();
  });

  router.get('/', (req, res) => res.json(store.list()));

  router.get('/:id', (req, res) => {
    const task = store.get(req.taskId);
    if (!task) return notFound(res);
    res.json(task);
  });

  router.post('/', validateTask, (req, res) => {
    const task = store.create(req.task);
    res.location(`/api/tasks/${task.id}`).status(201).json(task);
  });

  router.put('/:id', validateTask, (req, res) => {
    const task = store.update(req.taskId, req.task);
    if (!task) return notFound(res);
    res.json(task);
  });

  router.delete('/:id', (req, res) => {
    if (!store.remove(req.taskId)) return notFound(res);
    res.status(204).end();
  });

  return router;
}

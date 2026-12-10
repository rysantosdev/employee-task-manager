import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const defaultPath = fileURLToPath(new URL('./data/tasks.sqlite', import.meta.url));

export function openTaskStore(path = defaultPath) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 2000 });
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
      description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
      status TEXT NOT NULL CHECK (status IN ('Pending', 'In Progress', 'Completed')),
      dueDate TEXT NOT NULL
    ) STRICT;
  `);

  const list = db.prepare('SELECT * FROM tasks ORDER BY id DESC');
  const get = db.prepare('SELECT * FROM tasks WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO tasks (title, description, status, dueDate) VALUES (?, ?, ?, ?) RETURNING *',
  );
  const update = db.prepare(
    'UPDATE tasks SET title = ?, description = ?, status = ?, dueDate = ? WHERE id = ? RETURNING *',
  );
  const remove = db.prepare('DELETE FROM tasks WHERE id = ?');

  function create({ title, description, status, dueDate }) {
    return insert.get(title, description, status, dueDate);
  }

  return {
    list: () => list.all(),
    get: (id) => get.get(id),
    create,
    update: (id, { title, description, status, dueDate }) =>
      update.get(title, description, status, dueDate, id),
    remove: (id) => remove.run(id).changes === 1,
    seedIfEmpty(tasks) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const { count } = db.prepare('SELECT COUNT(*) AS count FROM tasks').get();
        if (count === 0) tasks.forEach(create);
        db.exec('COMMIT');
        return count === 0 ? tasks.length : 0;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}

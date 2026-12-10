const statuses = new Set(['Pending', 'In Progress', 'Completed']);

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTask(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Send a JSON object with the task fields.' });
  }

  const { title, description = '', status, dueDate } = body;
  const fields = {};
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle || cleanTitle.length > 120 || cleanTitle.includes('\0')) {
    fields.title = 'Enter a title between 1 and 120 characters.';
  }
  if (typeof description !== 'string' || description.length > 2000 || description.includes('\0')) {
    fields.description = 'Enter a description of up to 2,000 characters.';
  }
  if (!statuses.has(status)) fields.status = 'Choose Pending, In Progress, or Completed.';
  if (!isCalendarDate(dueDate)) fields.dueDate = 'Enter a valid date in YYYY-MM-DD format.';
  if (Object.keys(fields).length) {
    return res.status(400).json({ error: 'Check the task fields and try again.', fields });
  }

  req.task = { title: cleanTitle, description: description.trim(), status, dueDate };
  next();
}

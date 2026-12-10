const requestTimeoutMs = 10_000;

export class TaskApiError extends Error {
  constructor(message, { fields = {}, uncertainWrite = false } = {}) {
    super(message);
    this.fields = fields;
    this.uncertainWrite = uncertainWrite;
  }
}

async function request(path, { method = 'GET', task, signal } = {}) {
  const timeout = AbortSignal.timeout(requestTimeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  let data;
  try {
    response = await fetch(`/api/tasks${path}`, {
      method,
      signal: requestSignal,
      ...(task && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(task),
      }),
    });
    if (response.status === 204) return;
    data = await response.json().catch(() => null);
    requestSignal.throwIfAborted();
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) {
      if (method === 'GET') {
        throw new TaskApiError('Loading tasks timed out. Check your connection and try again.');
      }
      throw new TaskApiError(
        'The request timed out. The server may have processed it. Close and refresh the task list to check before trying again.',
        { uncertainWrite: true },
      );
    }
    throw new TaskApiError('Could not reach the server. Check your connection and try again.');
  }

  if (!response.ok || data === null) {
    throw new TaskApiError(
      data?.error ?? 'The server could not complete the request. Try again.',
      { fields: data?.fields },
    );
  }
  return data;
}

export const taskApi = {
  list: (signal) => request('', { signal }),
  create: (task) => request('', { method: 'POST', task }),
  update: (id, task) => request(`/${id}`, { method: 'PUT', task }),
  remove: (id) => request(`/${id}`, { method: 'DELETE' }),
};

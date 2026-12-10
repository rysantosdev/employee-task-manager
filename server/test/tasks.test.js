import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app.js';
import { openTaskStore } from '../database/tasks.js';

const sample = { title: '  Review checklist  ', status: 'Pending', dueDate: '2028-02-29' };
const entry = fileURLToPath(new URL('../index.js', import.meta.url));

function request(base, path = '', method = 'GET', body) {
  return fetch(`${base}/api/tasks${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });
}

async function startTestServer(t) {
  const store = openTaskStore(':memory:');
  const server = createApp(store).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    store.close();
  });
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('creates, lists, reads, updates and deletes tasks over HTTP', async (t) => {
  const url = await startTestServer(t);
  assert.deepEqual(await (await request(url)).json(), []);

  const created = await request(url, '', 'POST', sample);
  assert.equal(created.status, 201);
  const task = await created.json();
  assert.deepEqual(task, { ...sample, title: 'Review checklist', description: '', id: 1 });
  assert.equal(created.headers.get('location'), '/api/tasks/1');
  assert.deepEqual(await (await request(url)).json(), [task]);
  const read = await request(url, '/1');
  assert.equal(read.status, 200);
  assert.deepEqual(await read.json(), task);

  const fields = { ...sample, title: "Audit team's checklist", description: 'Fictional update', status: 'In Progress' };
  const updated = await request(url, '/1', 'PUT', fields);
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { ...fields, id: 1 });
  assert.deepEqual(await (await request(url, '/1')).json(), { ...fields, id: 1 });

  const deleted = await request(url, '/1', 'DELETE');
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
  assert.deepEqual(await (await request(url)).json(), []);
  const next = await (await request(url, '', 'POST', { ...sample, status: 'Completed' })).json();
  assert.ok(next.id > task.id);
});

test('rejects missing and invalid fields on create and update', async (t) => {
  const url = await startTestServer(t);
  await request(url, '', 'POST', sample);
  const cases = [
    ['title', undefined], ['title', '  '], ['title', 'x'.repeat(121)],
    ['status', undefined], ['status', 'Archived'], ['status', 'pending'],
    ['dueDate', undefined], ['dueDate', '2027-02-29'], ['dueDate', '2028-2-3'],
    ['description', null], ['description', 'x'.repeat(2001)],
  ];
  for (const [method, path] of [['POST', ''], ['PUT', '/1']]) {
    for (const [field, value] of cases) {
      const response = await request(url, path, method, { ...sample, [field]: value });
      assert.equal(response.status, 400, `${method} ${field} = ${value}`);
      assert.ok((await response.json()).fields[field]);
    }
  }
  const unchanged = await (await request(url)).json();
  assert.equal(unchanged.length, 1);
  assert.equal(unchanged[0].status, 'Pending');
});

test('returns JSON errors for invalid IDs, missing resources, and bad bodies', async (t) => {
  const url = await startTestServer(t);
  for (const path of ['/hello', '/0', '/1e2', '/9007199254740992', '/%ZZ']) {
    assert.equal((await request(url, path)).status, 400, path);
  }
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const response = await request(url, '/999', method, method === 'PUT' ? sample : undefined);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Task not found.' });
  }
  for (const body of ['{', 'null', []]) {
    const response = await request(url, '', 'POST', body);
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.equal((await request(url, '', 'POST', { title: 'x'.repeat(40000) })).status, 413);
  assert.equal((await fetch(`${url}/api/missing`)).status, 404);
});

test('keeps committed changes across separate backend processes', { timeout: 15000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'taskline-api-'));
  const database = join(directory, 'persistence.sqlite');
  let child;

  async function start() {
    child = spawn(process.execPath, [entry], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DATABASE_PATH: database },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    return new Promise((resolve, reject) => {
      let output = '';
      child.stdout.on('data', (chunk) => {
        output += chunk;
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) resolve(match[0]);
      });
      child.once('error', reject);
      child.once('exit', (code) => reject(new Error(`Backend exited with code ${code}`)));
    });
  }

  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }

  try {
    const first = await start();
    const task = await (await request(first, '', 'POST', sample)).json();
    const removed = await (await request(first, '', 'POST', sample)).json();
    assert.equal((await request(first, `/${removed.id}`, 'DELETE')).status, 204);
    assert.equal((await request(first, `/${task.id}`, 'PUT', { ...sample, status: 'Completed' })).status, 200);
    await stop();

    const restarted = await start();
    assert.deepEqual(await (await request(restarted)).json(), [{ ...task, status: 'Completed' }]);
  } finally {
    await stop();
    await rm(directory, { recursive: true, force: true });
  }
});

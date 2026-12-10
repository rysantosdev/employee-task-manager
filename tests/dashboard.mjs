import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createApp } from '../server/app.js';
import { openTaskStore } from '../server/database/tasks.js';

const seedScript = fileURLToPath(new URL('../server/database/seed.js', import.meta.url));
let browser;

before(async () => {
  const executablePath = process.env.BROWSER_EXECUTABLE;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'msedge' });
});

after(async () => {
  await browser?.close();
});

async function setup(t, { seed = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'taskline-browser-'));
  const path = join(directory, 'tasks.sqlite');
  if (seed) execFileSync(process.execPath, [seedScript], { env: { ...process.env, DATABASE_PATH: path } });
  const store = openTaskStore(path);
  const server = createApp(store).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(async () => {
    await page.close();
    await new Promise((resolve) => server.close(resolve));
    store.close();
    await rm(directory, { recursive: true, force: true });
    assert.deepEqual(errors, [], 'Unexpected errors on the page');
  });
  return { page, url: `http://127.0.0.1:${server.address().port}` };
}

async function checkCount(page, expected) {
  const count = page.locator('[data-metric="brand"] dd');
  await count.filter({ hasText: new RegExp(`^${expected}$`) }).waitFor();
  assert.equal(await count.textContent(), String(expected));
}

async function fillTask(page, { title, description = '', status = 'Pending' }) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByLabel('Description').fill(description);
  await dialog.getByLabel('Status').selectOption(status);
  await dialog.getByLabel('Due date').fill('2028-02-29');
  return dialog;
}

async function createTask(page, task) {
  await page.locator('.panel-header').getByRole('button', { name: 'Add task' }).click();
  const dialog = await fillTask(page, task);
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByText('Task created.', { exact: true }).waitFor();
}

test('dashboard CRUD, instant search, stable total, and persisted reload', { timeout: 30000 }, async (t) => {
  const { page, url } = await setup(t);
  await page.goto(url);
  await page.getByRole('heading', { name: 'No tasks yet' }).waitFor();
  await checkCount(page, 0);

  await createTask(page, { title: 'Review onboarding', description: 'Prepare a fictional orientation guide' });
  await checkCount(page, 1);
  await createTask(page, { title: 'Plan monthly review', description: 'Check the scanner inventory', status: 'In Progress' });
  await checkCount(page, 2);

  const search = page.getByRole('searchbox', { name: 'Search tasks' });
  await search.pressSequentially('ONBOARD');
  await page.getByText('Showing 1 of 2 tasks').waitFor();
  await page.getByText('Review onboarding', { exact: true }).waitFor();
  await checkCount(page, 2);

  await search.fill('  SCANNER  ');
  await page.getByText('Plan monthly review', { exact: true }).waitFor();
  assert.equal(await page.getByText('Review onboarding', { exact: true }).count(), 0);
  await checkCount(page, 2);

  await search.fill('no such task');
  await page.getByRole('heading', { name: 'No matching tasks' }).waitFor();
  await page.getByText('Showing 0 of 2 tasks').waitFor();
  await checkCount(page, 2);

  await createTask(page, { title: 'Fictional document review', status: 'Completed' });
  await checkCount(page, 3);
  await page.getByText('Showing 0 of 3 tasks').waitFor();
  await page.getByRole('button', { name: 'Clear search', exact: true }).first().click();

  await page.getByRole('button', { name: 'Edit Review onboarding' }).click();
  const edit = page.getByRole('dialog');
  assert.equal(await edit.getByLabel('Title').inputValue(), 'Review onboarding');
  await edit.getByLabel('Title').fill('Review onboarding checklist');
  await edit.getByLabel('Status').selectOption('Completed');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Task updated.', { exact: true }).waitFor();
  const editedRow = page.getByRole('row').filter({ hasText: 'Review onboarding checklist' });
  await editedRow.getByText('Completed').waitFor();
  await editedRow.getByText('Feb 29, 2028').waitFor();

  await search.fill('scanner');
  await page.getByRole('button', { name: 'Delete Plan monthly review' }).click();
  const cancel = page.getByRole('dialog').getByRole('button', { name: 'Cancel' });
  assert.equal(await cancel.evaluate((button) => document.activeElement === button), true);
  await cancel.click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await checkCount(page, 3);
  await page.getByRole('button', { name: 'Delete Plan monthly review' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete task', exact: true }).click();
  await page.getByText('Task deleted.', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'No matching tasks' }).waitFor();
  await checkCount(page, 2);

  await page.reload();
  await checkCount(page, 2);
  await page.getByText('Review onboarding checklist', { exact: true }).waitFor();
  assert.equal(await page.getByText('Plan monthly review', { exact: true }).count(), 0);
});

test('dashboard exposes loading, recovers from failed reads, and retains inputs after a failed write', { timeout: 30000 }, async (t) => {
  const { page, url } = await setup(t);
  let release;
  const pause = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/tasks', async (route) => {
    await pause;
    await route.abort('failed');
  }, { times: 1 });

  await page.goto(url);
  try {
    await page.getByText('Loading tasks…', { exact: true }).waitFor({ timeout: 5000 });
  } finally {
    release();
  }
  await page.getByRole('heading', { name: 'Couldn’t load tasks' }).waitFor();
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('heading', { name: 'No tasks yet' }).waitFor();

  await page.locator('.panel-header').getByRole('button', { name: 'Add task' }).click();
  const dialog = await fillTask(page, { title: 'Retry a fictional task' });
  await page.route('**/api/tasks', (route) => route.abort('failed'), { times: 1 });
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await dialog.getByRole('alert').getByText(/Could not reach the server/).waitFor();
  assert.equal(await dialog.getByLabel('Title').inputValue(), 'Retry a fictional task');
  assert.equal((await (await fetch(`${url}/api/tasks`)).json()).length, 0);
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await page.getByText('Task created.', { exact: true }).waitFor();
  await checkCount(page, 1);

  await page.getByRole('button', { name: 'Delete Retry a fictional task' }).click();
  await page.route('**/api/tasks/*', (route) => route.abort('failed'), { times: 1 });
  await dialog.getByRole('button', { name: 'Delete task' }).click();
  await dialog.getByRole('alert').getByText(/Could not reach the server/).waitFor();
  assert.equal((await (await fetch(`${url}/api/tasks`)).json()).length, 1);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await checkCount(page, 1);
});

test('a timed-out create preserves inputs and refreshes without submitting again', { timeout: 30000 }, async (t) => {
  const { page, url } = await setup(t);
  await page.goto(url);
  await checkCount(page, 0);
  await page.locator('.panel-header').getByRole('button', { name: 'Add task' }).click();
  const task = { title: 'Fictional delayed write', description: 'Keep the original entry', status: 'In Progress' };
  const dialog = await fillTask(page, task);

  const isCreate = (request) => request.method() === 'POST' && request.url() === `${url}/api/tasks`;
  const writes = [];
  page.on('request', (request) => {
    if (isCreate(request)) writes.push(request);
  });
  await page.route('**/api/tasks', async (route) => {
    // Commit to the real database without delivering the response to the browser.
    const response = await route.fetch();
    await response.dispose();
  }, { times: 1 });

  await dialog.getByRole('button', { name: 'Create task' }).click();
  await dialog.getByRole('button', { name: /^Saving/ }).waitFor();
  const alert = dialog.getByRole('alert');
  await alert.getByText(/timed out.*may have processed.*refresh the task list/i).waitFor({ timeout: 15000 });
  assert.equal(await dialog.getByLabel('Title').inputValue(), task.title);
  assert.equal(await dialog.getByLabel('Description').inputValue(), task.description);
  assert.equal(await dialog.getByLabel('Status').inputValue(), task.status);
  assert.equal(await dialog.getByLabel('Due date').inputValue(), '2028-02-29');
  assert.equal(await dialog.getByRole('button', { name: 'Create task' }).isDisabled(), true);
  assert.equal(await dialog.getByRole('button', { name: 'Close dialog' }).isEnabled(), true);
  const persisted = await (await fetch(`${url}/api/tasks`)).json();
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].title, task.title);

  await dialog.getByRole('button', { name: 'Close and refresh' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await checkCount(page, 1);
  await page.getByRole('row').filter({ hasText: task.title }).waitFor();
  assert.equal(writes.length, 1);
  assert.equal((await (await fetch(`${url}/api/tasks`)).json()).length, 1);
});

test('seeded dashboard and task dialog fit desktop, tablet, and mobile viewports', { timeout: 30000 }, async (t) => {
  const { page, url } = await setup(t, { seed: true });
  await mkdir('test-results', { recursive: true });

  for (const [name, width, height, columns] of [
    ['desktop', 1440, 1000, 4],
    ['tablet', 768, 1024, 4],
    ['mobile', 390, 844, 2],
    ['narrow-mobile', 320, 568, 2],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await checkCount(page, 8);
    assert.equal(await page.getByRole('row').count(), 9);
    assert.equal(await page.locator('.summary-grid').evaluate(
      (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
    ), columns, name);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    if (name !== 'narrow-mobile') await page.screenshot({ path: `test-results/${name}.png`, fullPage: true });

    await page.locator('.panel-header').getByRole('button', { name: 'Add task' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.equal(await page.getByLabel('Title', { exact: true }).evaluate(
      (input) => document.activeElement === input,
    ), true);
    const box = await dialog.boundingBox();
    assert.ok(box.width > 200 && box.x >= 0 && box.x + box.width <= width, name);
    assert.ok(box.y >= 0 && box.y + box.height <= height, name);
    if (name === 'mobile') await page.screenshot({ path: 'test-results/mobile-dialog.png' });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  }
});

import { useEffect, useState } from 'react';
import {
  AlertCircle, CalendarDays, ChevronRight, CircleCheck, ClipboardList,
  LayoutGrid, ListTodo, LoaderCircle, Plus, Search, X,
} from 'lucide-react';
import { DeleteDialog, TaskDialog } from '../components/TaskDialog';
import { TaskEmpty, TaskTable } from '../components/TaskTable';
import { statuses } from '../components/task-display';
import { taskApi } from '../services/tasks';

const dateLabel = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
});

function Sidebar() {
  const [section, setSection] = useState(window.location.hash);

  useEffect(() => {
    const onHashChange = () => setSection(window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <aside className="sidebar">
      <a className="brand" href="#dashboard">
        <span className="brand-icon"><ListTodo size={23} strokeWidth={2.5} aria-hidden="true" /></span>
        <span>Taskline</span>
      </a>
      <nav aria-label="Workspace navigation" className="sidebar-nav">
        <span className="nav-label">Workspace</span>
        <a href="#dashboard" aria-current={section !== '#tasks' ? 'location' : undefined}>
          <LayoutGrid size={17} aria-hidden="true" /><span>Overview</span>
        </a>
        <a href="#tasks" aria-current={section === '#tasks' ? 'location' : undefined}>
          <ClipboardList size={18} aria-hidden="true" /><span>All tasks</span>
        </a>
      </nav>
    </aside>
  );
}

function TaskSummary({ tasks, ready }) {
  const metrics = [
    { name: 'Total tasks', tone: 'brand', Icon: ClipboardList, count: tasks.length },
    ...Object.entries(statuses).map(([name, display]) => ({
      name,
      ...display,
      count: tasks.filter((task) => task.status === name).length,
    })),
  ];

  return (
    <dl className="summary-grid" aria-label="Task counts">
      {metrics.map(({ name, tone, Icon, count }) => (
        <div className="summary-card" key={name} data-metric={tone}>
          <dt>
            <span className="metric-icon" data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
            <span>{name}</span>
          </dt>
          <dd aria-label={ready ? undefined : 'Unavailable'}>{ready ? count : '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Dashboard() {
  const [tasks, setTasks] = useState([]);
  const [load, setLoad] = useState({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    taskApi.list(controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setTasks(data);
      setLoad({ state: 'ready' });
    }).catch((error) => {
      if (!controller.signal.aborted) setLoad({ state: 'error', message: error.message });
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const search = query.trim().toLowerCase();
  const visible = tasks.filter(({ title, description }) =>
    title.toLowerCase().includes(search) || description.toLowerCase().includes(search),
  );
  const ready = load.state === 'ready';
  const add = () => {
    setNotice('');
    setDialog({ type: 'add' });
  };
  const close = () => setDialog(null);

  function refreshTasks() {
    setLoad({ state: 'loading' });
    setAttempt((count) => count + 1);
  }

  function closeAndRefresh() {
    close();
    refreshTasks();
  }

  async function save(values) {
    const edited = dialog.task;
    const task = edited ? await taskApi.update(edited.id, values) : await taskApi.create(values);
    setTasks((current) => edited
      ? current.map((entry) => entry.id === task.id ? task : entry)
      : [task, ...current]);
    close();
    setNotice(edited ? 'Task updated.' : 'Task created.');
  }

  async function remove(id) {
    await taskApi.remove(id);
    setTasks((current) => current.filter((task) => task.id !== id));
    close();
    setNotice('Task deleted.');
    window.requestAnimationFrame(() => document.getElementById('tasks-heading')?.focus());
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#dashboard">Skip to content</a>
      <Sidebar />
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>Tasks</strong></div>
          <div className="topbar-date"><CalendarDays size={16} aria-hidden="true" />{dateLabel.format(new Date())}</div>
        </header>
        <main className="dashboard" id="dashboard" tabIndex={-1}>
          <div className="overview">
            <h1>Task dashboard</h1>
            <p>Manage your team’s work and stay on top of deadlines.</p>
          </div>
          <TaskSummary tasks={tasks} ready={ready} />

          <section className="task-panel" id="tasks" aria-labelledby="tasks-heading" aria-busy={load.state === 'loading'}>
            <header className="panel-header">
              <div>
                <h2 id="tasks-heading" tabIndex={-1}>All tasks</h2>
                <p>Search by title or description.</p>
              </div>
              <div className="panel-controls">
                <div className="search-box">
                  <Search size={17} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search tasks"
                    placeholder="Search tasks…"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  {query && <button className="icon-button" type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={15} /></button>}
                </div>
                <button className="button button-primary" type="button" onClick={add} disabled={!ready}>
                  <Plus size={18} aria-hidden="true" /> Add task
                </button>
              </div>
            </header>

            {load.state === 'loading' && <div className="panel-state" role="status"><LoaderCircle className="animate-spin" size={25} aria-hidden="true" />Loading tasks…</div>}
            {load.state === 'error' && (
              <div className="panel-state">
                <div role="alert">
                  <span className="state-icon" data-tone="danger"><AlertCircle size={23} aria-hidden="true" /></span>
                  <h3>Couldn’t load tasks</h3>
                  <p>{load.message}</p>
                </div>
                <button className="button button-secondary" type="button" onClick={refreshTasks}>Try again</button>
              </div>
            )}
            {ready && (visible.length ? (
              <TaskTable
                tasks={visible}
                onEdit={(task) => { setNotice(''); setDialog({ type: 'edit', task }); }}
                onDelete={(task) => { setNotice(''); setDialog({ type: 'delete', task }); }}
              />
            ) : <TaskEmpty searched={Boolean(search)} onClear={() => setQuery('')} onAdd={add} />)}
            {ready && (
              <footer className="panel-footer" aria-live="polite">
                {search ? `Showing ${visible.length} of ${tasks.length} tasks` : `Showing ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`}
              </footer>
            )}
          </section>
        </main>
      </div>
      {dialog?.type === 'delete' && <DeleteDialog task={dialog.task} onClose={close} onCloseAndRefresh={closeAndRefresh} onConfirm={remove} />}
      {dialog && dialog.type !== 'delete' && <TaskDialog task={dialog.task} onClose={close} onCloseAndRefresh={closeAndRefresh} onSave={save} />}
      <div className="notice-region" role="status">
        {notice && (
          <div className="notice">
            <CircleCheck size={21} aria-hidden="true" />
            <span>{notice}</span>
            <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={17} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

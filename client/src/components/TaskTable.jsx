import { CalendarDays, ClipboardList, Pencil, Search, Trash2 } from 'lucide-react';
import { formatDate, statuses } from './task-display';

export function TaskTable({ tasks, onEdit, onDelete }) {
  return (
    <div role="table" aria-label="Tasks" className="task-table">
      <div role="rowgroup" className="task-table-head">
        <div role="row" className="task-row">
          <span role="columnheader">Task name</span>
          <span role="columnheader">Status</span>
          <span role="columnheader">Due date</span>
          <span role="columnheader" className="text-right">Actions</span>
        </div>
      </div>
      <div role="rowgroup">
        {tasks.map((task) => {
          const { tone, Icon } = statuses[task.status];
          return (
            <div className="task-row task-table-item" role="row" key={task.id}>
              <div className="task-name" role="cell">
                <span className="task-icon" aria-hidden="true"><ClipboardList size={18} /></span>
                <div className="min-w-0">
                  <p className="task-title">{task.title}</p>
                  {task.description && <p className="task-description">{task.description}</p>}
                </div>
              </div>
              <div className="task-status" role="cell">
                <span className="badge" data-tone={tone}><Icon size={13} aria-hidden="true" />{task.status}</span>
              </div>
              <div className="task-date" role="cell">
                <CalendarDays size={15} aria-hidden="true" />
                <time dateTime={task.dueDate}>{formatDate(task.dueDate)}</time>
              </div>
              <div className="task-actions" role="cell">
                <button className="icon-button" type="button" aria-label={`Edit ${task.title}`} title="Edit task" onClick={() => onEdit(task)}>
                  <Pencil size={16} />
                </button>
                <button className="icon-button delete-action" type="button" aria-label={`Delete ${task.title}`} title="Delete task" onClick={() => onDelete(task)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TaskEmpty({ searched, onClear, onAdd }) {
  const Icon = searched ? Search : ClipboardList;
  return (
    <div className="panel-state">
      <span className="state-icon"><Icon size={23} aria-hidden="true" /></span>
      <h3>{searched ? 'No matching tasks' : 'No tasks yet'}</h3>
      <p>{searched ? 'Try a different title or description.' : 'Create a task to start organizing your work.'}</p>
      <button className="button button-secondary" type="button" onClick={searched ? onClear : onAdd}>
        {searched ? 'Clear search' : 'Add task'}
      </button>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ClipboardList, Trash2, X } from 'lucide-react';
import { statuses } from './task-display';

function Dialog({ title, description, icon: Icon, danger, busy, onClose, children }) {
  const element = useRef(null);

  useEffect(() => {
    const dialog = element.current;
    dialog.showModal();
    dialog.querySelector('[data-initial-focus]').focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={element}
      className="dialog"
      aria-labelledby="dialog-title"
      aria-describedby="dialog-description"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="dialog-header">
        <span className="state-icon" data-tone={danger ? 'danger' : 'brand'}><Icon size={21} aria-hidden="true" /></span>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={20} /></button>
        <h2 id="dialog-title">{title}</h2>
        <p id="dialog-description">{description}</p>
      </div>
      {children}
    </dialog>
  );
}

function Message({ error }) {
  return error && (
    <div className="form-error" role="alert">
      <AlertCircle className="shrink-0" size={17} aria-hidden="true" />{error.message}
    </div>
  );
}

export function TaskDialog({ task, onClose, onCloseAndRefresh, onSave }) {
  const [values, setValues] = useState(() => ({
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: task?.status ?? 'Pending',
    dueDate: task?.dueDate ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const titleInput = useRef(null);
  const uncertainWrite = error?.uncertainWrite;
  const dismiss = uncertainWrite ? onCloseAndRefresh : onClose;

  function field(name) {
    const invalid = Boolean(error?.fields?.[name]);
    return {
      id: `task-${name}`,
      name,
      value: values[name],
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? `error-${name}` : undefined,
      onChange: (event) => setValues({ ...values, [name]: event.target.value }),
    };
  }

  function fieldError(name) {
    return error?.fields?.[name] && <p className="field-error" id={`error-${name}`}>{error.fields[name]}</p>;
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || uncertainWrite) return;
    if (!values.title.trim()) {
      setError({ message: 'Enter a title to continue.', fields: { title: 'Title is required.' } });
      titleInput.current.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSave(values);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={task ? 'Edit task' : 'Add task'}
      description={task ? 'Update the details for this task.' : 'Enter the details for your new task.'}
      icon={ClipboardList}
      busy={busy}
      onClose={dismiss}
    >
      <form onSubmit={submit}>
        <fieldset className="dialog-body" disabled={busy}>
          <Message error={error} />
          <div className="form-field">
            <label htmlFor="task-title">Title</label>
            <input {...field('title')} ref={titleInput} data-initial-focus required maxLength={120} placeholder="e.g. Prepare onboarding checklist" />
            {fieldError('title')}
          </div>
          <div className="form-field">
            <label htmlFor="task-description">Description <span>(optional)</span></label>
            <textarea {...field('description')} rows={3} maxLength={2000} placeholder="Add details about the task..." />
            {fieldError('description')}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="form-field">
              <label htmlFor="task-status">Status</label>
              <div className="select-wrap">
                <select {...field('status')} required>
                  {Object.keys(statuses).map((status) => <option key={status}>{status}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              {fieldError('status')}
            </div>
            <div className="form-field">
              <label htmlFor="task-dueDate">Due date</label>
              <input {...field('dueDate')} type="date" min="0001-01-01" max="9999-12-31" required />
              {fieldError('dueDate')}
            </div>
          </div>
        </fieldset>
        <div className="dialog-footer">
          <button type="button" className="button button-secondary" disabled={busy} onClick={dismiss}>
            {uncertainWrite ? 'Close and refresh' : 'Cancel'}
          </button>
          <button type="submit" className="button button-primary" disabled={busy || uncertainWrite}>
            {busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function DeleteDialog({ task, onClose, onCloseAndRefresh, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const uncertainWrite = error?.uncertainWrite;
  const dismiss = uncertainWrite ? onCloseAndRefresh : onClose;

  async function confirm() {
    if (busy || uncertainWrite) return;
    setError(null);
    setBusy(true);
    try {
      await onConfirm(task.id);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Delete task?"
      description={<>Permanently delete <strong>“{task.title}”</strong> from the task list?</>}
      icon={Trash2}
      danger
      busy={busy}
      onClose={dismiss}
    >
      {error && <div className="dialog-body"><Message error={error} /></div>}
      <div className="dialog-footer">
        <button className="button button-secondary" type="button" data-initial-focus disabled={busy} onClick={dismiss}>
          {uncertainWrite ? 'Close and refresh' : 'Cancel'}
        </button>
        <button className="button button-danger" type="button" disabled={busy || uncertainWrite} onClick={confirm}>{busy ? 'Deleting…' : 'Delete task'}</button>
      </div>
    </Dialog>
  );
}

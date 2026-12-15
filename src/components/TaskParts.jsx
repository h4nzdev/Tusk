import { useEffect, useState } from 'react'
import { Circle, CircleDot, Trash2 } from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import { priorities, taskStatuses } from '../data/mock'
import { assignee, dueState, formatDue, initialsForName, isOverdue, PRIORITY_TONE, STATUS_TONE } from '../lib/derive'
import { useApp } from '../state/store'
import { Avatar, Badge, Button, Field, Modal, Select } from './ui'

function emptyForm(projectId, profile, projects) {
  const firstProjectId = projectId ?? projects?.[0]?.id ?? ''
  return {
    title: '',
    description: '',
    projectId: firstProjectId,
    status: 'To do',
    priority: 'Medium',
    assignee: profile?.email ?? 'me',
    due: new Date().toISOString().slice(0, 10),
    github: '',
  }
}

export function TaskDialog({ open, onClose, task, defaultProjectId }) {
  const { projects, createTask, updateTask, deleteTask, toast, profile } = useApp()
  const [form, setForm] = useState(() => emptyForm(defaultProjectId, profile, projects))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    if (task) {
      setForm({
        title: task.title,
        description: task.description ?? '',
        projectId: task.projectId,
        status: task.status,
        priority: task.priority,
        assignee: task.assignee,
        due: task.due,
        github: task.github?.ref ?? '',
      })
    } else {
      setForm(emptyForm(defaultProjectId, profile, projects))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task, defaultProjectId])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    if (!form.title.trim()) {
      setError('Give the task a title before saving.')
      return
    }
    if (!form.projectId) {
      setError('Create a project first, then add a task to it.')
      return
    }
    const payload = {
      ...form,
      github: form.github ? { type: 'ref', ref: form.github, title: form.github } : null,
    }
    if (task) {
      updateTask(task.id, { ...payload, labels: task.labels }, { silent: false })
      toast('Task updated', 'success', form.title)
      onClose()
    } else {
      createTask(payload)
      onClose()
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      description={task ? 'Changes stay in this browser session.' : 'Add a task to any project in the demo workspace.'}
      size="lg"
      footer={
        <>
          {task ? (
            <Button
              variant="ghost-danger"
              icon={Trash2}
              onClick={() => {
                deleteTask(task.id)
                onClose()
              }}
            >
              Delete
            </Button>
          ) : null}
          <span className="modal__footer-spacer" />
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="task-form">{task ? 'Save changes' : 'Create task'}</Button>
        </>
      }
    >
      <form id="task-form" className="form" onSubmit={submit}>
        <Field label="Title" htmlFor="task-title" required>
          <input
            id="task-title"
            className="input"
            value={form.title}
            onChange={set('title')}
            placeholder="e.g. Add saved addresses to checkout"
            autoFocus
          />
        </Field>
        {error ? <p className="form__error" role="alert">{error}</p> : null}
        <Field label="Description" htmlFor="task-description" hint="What does done look like?">
          <textarea
            id="task-description"
            className="input input--textarea"
            rows={3}
            value={form.description}
            onChange={set('description')}
            placeholder="Add context, acceptance notes, or links…"
          />
        </Field>
        <div className="form-grid">
          <Field label="Project" htmlFor="task-project">
            <Select
              id="task-project"
              value={form.projectId}
              onChange={(value) => setForm((current) => ({ ...current, projectId: value }))}
              options={projects.map((project) => ({ value: project.id, label: project.name }))}
            />
          </Field>
          <Field label="Assignee" htmlFor="task-assignee">
            <Select
              id="task-assignee"
              value={form.assignee}
              onChange={(value) => setForm((current) => ({ ...current, assignee: value }))}
              options={profile ? [{ value: profile.email, label: profile.name }] : [{ value: 'me', label: 'You' }]}
            />
          </Field>
          <Field label="Status" htmlFor="task-status">
            <Select
              id="task-status"
              value={form.status}
              onChange={(value) => setForm((current) => ({ ...current, status: value }))}
              options={taskStatuses}
            />
          </Field>
          <Field label="Priority" htmlFor="task-priority">
            <Select
              id="task-priority"
              value={form.priority}
              onChange={(value) => setForm((current) => ({ ...current, priority: value }))}
              options={priorities}
            />
          </Field>
          <Field label="Due date" htmlFor="task-due">
            <input id="task-due" type="date" className="input" value={form.due} onChange={set('due')} />
          </Field>
          <Field label="GitHub reference" htmlFor="task-github" hint="Optional. Shown as a mock link.">
            <span className="input-with-icon">
              <GithubIcon size={15} aria-hidden="true" />
              <input
                id="task-github"
                className="input"
                value={form.github}
                onChange={set('github')}
                placeholder="PR #184 or a commit sha"
              />
            </span>
          </Field>
        </div>
      </form>
    </Modal>
  )
}

export function TaskStatusSelect({ task, onChange, compact = false }) {
  return (
    <span className={`status-select status-select--${STATUS_TONE[task.status]}`}>
      {task.status === 'Completed' ? <CircleDot size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
      <select
        value={task.status}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`Change status for ${task.title}`}
        className={compact ? 'is-compact' : ''}
      >
        {taskStatuses.map((status) => (
          <option key={status} value={status}>{status}</option>
        ))}
      </select>
    </span>
  )
}

export function TaskRow({ task, project, onOpen, onStatusChange, dense = false }) {
  const { profile } = useApp()
  const person = assignee(task.assignee, profile)
  const due = dueState(task)
  const overdue = isOverdue(task.due, task.status)
  return (
    <div className={`task-row ${dense ? 'task-row--dense' : ''}`}>
      <div className="task-row__main">
        <TaskStatusSelect task={task} onChange={(status) => onStatusChange(task, status)} compact />
        <button type="button" className="task-row__open" onClick={() => onOpen(task)}>
          <span className="task-row__title">{task.title}</span>
          {task.description && !dense ? (
            <span className="task-row__desc">{task.description}</span>
          ) : null}
        </button>
      </div>
      <div className="task-row__meta">
        {project ? <span className="task-row__project">{project.client}</span> : null}
        {task.github ? (
          <span className="task-row__github" title={task.github.title}>
            <GithubIcon size={12} aria-hidden="true" />
            {task.github.ref}
          </span>
        ) : null}
        <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
        <Badge tone={due.tone === 'red' ? 'red' : 'gray'} className={overdue ? 'badge--alert' : ''}>
          {overdue ? `Overdue · ${formatDue(task.due)}` : due.label}
        </Badge>
        <Avatar person={person} size={24} />
      </div>
    </div>
  )
}

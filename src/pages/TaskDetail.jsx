import { useState } from 'react'
import {
  CheckSquare,
  Copy,
  FolderClosed,
  ListChecks,
  PenLine,
  Square,
  Trash2,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { TaskDialog, TaskStatusSelect } from '../components/TaskParts'
import { Avatar, Badge, Button, ConfirmModal, DatePicker, EmptyState, Select } from '../components/ui'
import { priorities } from '../data/mock'
import { assignee, dueState, formatDue, isOverdue, PRIORITY_TONE } from '../lib/derive'
import { useRouter } from '../lib/router'
import { useApp } from '../state/store'

function parseDescriptionLines(text) {
  if (!text || !text.trim()) return []
  return text.split(/\r?\n/).map((raw, index) => {
    const trimmed = raw.trim()
    const checkMatch = trimmed.match(/^-\s*\[([ xX])\]\s*(.+)$/)
    if (checkMatch) {
      return { type: 'check', index, checked: checkMatch[1].toLowerCase() === 'x', text: checkMatch[2] }
    }
    const bulletMatch = trimmed.match(/^-\s+(.+)$/)
    if (bulletMatch) {
      return { type: 'check', index, checked: false, text: bulletMatch[1] }
    }
    if (!trimmed) return { type: 'spacer', index }
    if (/^[A-Za-z][^:]{0,28}:$/.test(trimmed)) {
      return { type: 'heading', index, text: trimmed.slice(0, -1) }
    }
    return { type: 'text', index, text: trimmed }
  })
}

export function TaskDetail({ taskId, projectId }) {
  const { tasks, projects, profile, updateTask, deleteTask, toast } = useApp()
  const { navigate } = useRouter()
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const task = tasks.find((item) => item.id === taskId)
  const resolvedProjectId = projectId || task?.projectId
  const project = projects.find((item) => item.id === resolvedProjectId)
  const backPath = project ? `/projects/${project.id}/tasks` : '/tasks'

  if (!task) {
    return (
      <div className="page">
        <EmptyState
          icon={ListChecks}
          title="Task not found"
          description="This task may have been deleted or the link is outdated."
          action={<Button variant="primary" onClick={() => navigate(backPath)}>Back to tasks</Button>}
        />
      </div>
    )
  }

  const person = assignee(task.assignee, profile)
  const due = dueState(task)
  const overdue = isOverdue(task.due, task.status)
  const lines = parseDescriptionLines(task.description)

  const toggleChecklistLine = (lineIndex) => {
    const rawLines = (task.description || '').split(/\r?\n/)
    const line = rawLines[lineIndex]
    if (line === undefined) return
    const trimmed = line.trim()
    const checkMatch = trimmed.match(/^-\s*\[([ xX])\]\s*(.+)$/)
    if (checkMatch) {
      const nextMark = checkMatch[1].toLowerCase() === 'x' ? ' ' : 'x'
      rawLines[lineIndex] = `- [${nextMark}] ${checkMatch[2]}`
    } else {
      const bulletMatch = trimmed.match(/^-\s+(.+)$/)
      if (bulletMatch) rawLines[lineIndex] = `- [x] ${bulletMatch[1]}`
    }
    updateTask(task.id, { description: rawLines.join('\n') })
  }

  const handleDelete = () => {
    setConfirmDelete(true)
  }

  const confirmDeleteTask = () => {
    deleteTask(task.id)
    setConfirmDelete(false)
    navigate(backPath)
  }

  return (
    <div className="page page--project">
      <header className="project-head task-detail-head">
        <div className="project-head__text">
          {project ? (
            <button
              type="button"
              className="task-detail-head__crumb"
              onClick={() => navigate(`/projects/${project.id}`)}
            >
              <FolderClosed size={13} aria-hidden="true" />
              {project.client} · {project.name}
            </button>
          ) : null}
          <div className="project-head__title-line">
            <h1 className="page-title">{task.title}</h1>
          </div>
          <div className="task-detail-head__meta">
            <TaskStatusSelect task={task} onChange={(status) => updateTask(task.id, { status })} />
            <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority} priority</Badge>
            <Badge tone={due.tone === 'red' ? 'red' : 'gray'}>
              {overdue ? `Overdue · ${formatDue(task.due)}` : due.label}
            </Badge>
            {task.github ? (
              <span className="task-detail-head__ref">
                <GithubIcon size={12} aria-hidden="true" />
                {task.github.ref}
              </span>
            ) : null}
          </div>
        </div>
        <div className="project-head__actions">
          <Button variant="secondary" icon={PenLine} onClick={() => setEditOpen(true)}>
            Edit
          </Button>
          <Button variant="secondary" icon={Trash2} onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </header>

      <div className="project-overview">
        <section className="card task-detail-body">
          <h2 className="card__title">Description</h2>
          {lines.length > 0 ? (
            <div className="task-detail-desc">
              {lines.map((item) => {
                if (item.type === 'spacer') return <div key={item.index} className="task-detail-desc__gap" />
                if (item.type === 'heading') {
                  return <h3 key={item.index} className="task-detail-desc__heading">{item.text}</h3>
                }
                if (item.type === 'check') {
                  return (
                    <button
                      key={item.index}
                      type="button"
                      className={`task-detail-check ${item.checked ? 'is-checked' : ''}`}
                      onClick={() => toggleChecklistLine(item.index)}
                      aria-pressed={item.checked}
                    >
                      {item.checked ? (
                        <CheckSquare size={16} aria-hidden="true" className="task-detail-check__icon" />
                      ) : (
                        <Square size={16} aria-hidden="true" className="task-detail-check__icon" />
                      )}
                      <span>{item.text}</span>
                    </button>
                  )
                }
                return <p key={item.index} className="task-detail-desc__p">{item.text}</p>
              })}
            </div>
          ) : (
            <div className="task-detail-empty">
              <p className="muted">No description yet.</p>
              <Button variant="secondary" size="sm" icon={PenLine} onClick={() => setEditOpen(true)}>
                Add description
              </Button>
            </div>
          )}
          {task.prompt ? (
            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                <h2 className="card__title" style={{ margin: 0 }}>Coding agent prompt</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Copy}
                  onClick={() => {
                    navigator.clipboard?.writeText(task.prompt)
                    toast('Prompt copied', 'success')
                  }}
                >
                  Copy prompt
                </Button>
              </div>
              <p className="task-detail-desc__p" style={{ whiteSpace: 'pre-wrap' }}>{task.prompt}</p>
            </div>
          ) : null}
        </section>

        <aside className="card task-detail-meta" aria-label="Task details">
          <h2 className="card__title">Details</h2>
          <dl className="task-detail-list">
            <div className="task-detail-list__row">
              <dt>Project</dt>
              <dd>
                {project ? (
                  <button type="button" className="link-btn" onClick={() => navigate(`/projects/${project.id}`)}>
                    {project.name}
                  </button>
                ) : (
                  <span className="muted">None</span>
                )}
              </dd>
            </div>
            <div className="task-detail-list__row">
              <dt>Assignee</dt>
              <dd className="task-detail-list__person">
                <Avatar person={person} size={22} />
                <span>{person.name}</span>
              </dd>
            </div>
            <div className="task-detail-list__row">
              <dt>Status</dt>
              <dd>
                <TaskStatusSelect task={task} onChange={(status) => updateTask(task.id, { status })} />
              </dd>
            </div>
            <div className="task-detail-list__row">
              <dt>Priority</dt>
              <dd>
                <Select
                  value={task.priority}
                  onChange={(priority) => updateTask(task.id, { priority })}
                  options={priorities}
                  aria-label="Task priority"
                />
              </dd>
            </div>
            <div className="task-detail-list__row">
              <dt>Due date</dt>
              <dd>
                <DatePicker
                  value={task.due}
                  onChange={(dueValue) => updateTask(task.id, { due: dueValue })}
                  placeholder="Pick a due date"
                />
              </dd>
            </div>
            {task.github ? (
              <div className="task-detail-list__row">
                <dt>GitHub</dt>
                <dd className="task-detail-list__mono">
                  <GithubIcon size={13} aria-hidden="true" />
                  <span>{task.github.ref}</span>
                </dd>
              </div>
            ) : null}
            {task.labels?.length ? (
              <div className="task-detail-list__row">
                <dt>Labels</dt>
                <dd className="task-detail-list__tags">
                  {task.labels.map((label) => (
                    <Badge key={label} tone="gray">{label}</Badge>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
        </aside>
      </div>

      <TaskDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        task={task}
        defaultProjectId={task.projectId}
      />

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={confirmDeleteTask}
        title="Delete task?"
        description={`"${task.title}" will be removed. You can press Ctrl+Z right after to undo.`}
        confirmLabel="Delete task"
        confirmIcon={Trash2}
      />
    </div>
  )
}

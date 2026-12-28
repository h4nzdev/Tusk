import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Circle, CircleDot, Copy, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import { priorities, taskStatuses } from '../data/mock'
import { assignee, dueState, formatDue, initialsForName, isOverdue, PRIORITY_TONE, STATUS_TONE } from '../lib/derive'
import { useApp } from '../state/store'
import { assistantService, getAuthToken } from '../services'
import { Avatar, Badge, Button, DatePicker, Field, Modal, Select, Switch } from './ui'
import { AiIssueCard } from './AiIssueCard'

function emptyForm(projectId, profile, projects, milestoneId = '') {
  const firstProjectId = projectId ?? projects?.[0]?.id ?? ''
  return {
    title: '',
    description: '',
    prompt: '',
    projectId: firstProjectId,
    milestoneId: milestoneId ?? '',
    status: 'To do',
    priority: 'Medium',
    assignee: profile?.email ?? 'me',
    due: new Date().toISOString().slice(0, 10),
    github: '',
  }
}

const AI_SAMPLES = [
  {
    label: 'Bug report',
    text: 'URGENT: Fix checkout promo code applying twice when user clicks apply fast. Check PR #214 and add a guard before tomorrow.',
  },
  {
    label: 'Client request',
    text: 'Client asked to add CSV export on the invoices table with date range filter. Medium priority, target in 5 days.',
  },
  {
    label: 'PR follow-up',
    text: 'Polish mobile spacing on the settings page and update dark mode contrast. Low priority, PR #189.',
  },
]

function addDaysIso(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseTaskWithMockAI(raw) {
  const text = raw.trim()
  const lower = text.toLowerCase()

  // Extract GitHub reference (PR #123, #123, or 7-char sha)
  const prMatch = text.match(/\bPR\s*#\d+/i) || text.match(/#\d+/)
  const github = prMatch ? prMatch[0].replace(/\s+/g, ' ').toUpperCase() : ''

  // Priority detection
  let priority = 'Medium'
  if (/\b(urgent|asap|critical|blocker|p0|immediately)\b/i.test(lower)) priority = 'Urgent'
  else if (/\b(high|important|broken|crash|bug|fix|security)\b/i.test(lower)) priority = 'High'
  else if (/\b(low|minor|polish|nice to have|later)\b/i.test(lower)) priority = 'Low'

  // Status detection
  let status = 'To do'
  if (/\b(in review|reviewing|ready for review)\b/i.test(lower)) status = 'In review'
  else if (/\b(in progress|working on|started)\b/i.test(lower)) status = 'In progress'

  // Due date detection
  let due = addDaysIso(3)
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  const inDaysMatch = lower.match(/\bin\s+(\d+)\s+days?\b/)
  if (isoMatch) due = isoMatch[1]
  else if (/\btoday\b/.test(lower)) due = addDaysIso(0)
  else if (/\btomorrow\b/.test(lower)) due = addDaysIso(1)
  else if (inDaysMatch) due = addDaysIso(Math.min(90, Number(inDaysMatch[1])))
  else if (/\bnext week\b/.test(lower)) due = addDaysIso(7)

  // Clean concise title from first sentence/line
  const firstLine = text.split(/\r?\n/)[0].split(/(?<=[.!?])\s+/)[0]
  let title = firstLine
    .replace(/^[-*•\d.)\s]+/, '')
    .replace(/^(urgent|high|low|todo|bug|task|client asked to|please|need to)\s*[:,-]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim()
  if (title.length > 72) title = `${title.slice(0, 69).trim()}…`
  if (title) title = title[0].toUpperCase() + title.slice(1)

  const description = `Context:\n${text}\n\nDone when:\n- Core change implemented and verified\n- Edge cases & UI checked in light/dark theme`

  return { title, description, priority, status, due, github }
}

function buildFallbackAgentPrompt({ title, description, projectName, milestoneLabel }) {
  const cleanTitle = String(title || '').trim()
  const cleanDesc = String(description || '').trim()
  return [
    `Implement: ${cleanTitle || 'this task'}${projectName ? ` in ${projectName}` : ''}${milestoneLabel ? ` (Milestone: ${milestoneLabel})` : ''}.`,
    cleanDesc ? `\nRequirements:\n${cleanDesc}` : '',
    '\nConstraints:\n- Keep changes minimal and consistent with existing codebase patterns.\n- Preserve existing behavior for unaffected flows.\n- Handle edge cases and validation cleanly.',
    '\nDone when:\n- Feature works as described\n- Lint and build/tests pass with no errors',
  ]
    .filter(Boolean)
    .join('\n')
}

export function TaskDialog({ open, onClose, task, defaultProjectId, defaultMilestoneId = '' }) {
  const { projects, createTask, updateTask, deleteTask, toast, profile } = useApp()
  const [form, setForm] = useState(() => emptyForm(defaultProjectId, profile, projects, defaultMilestoneId))
  const [error, setError] = useState('')
  const [aiInput, setAiInput] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiFilled, setAiFilled] = useState(false)
  const [wantPrompt, setWantPrompt] = useState(false)
  const [promptBusy, setPromptBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setAiInput('')
    setAiBusy(false)
    setAiFilled(false)
    setPromptBusy(false)
    setConfirmDelete(false)
    if (task) {
      setWantPrompt(Boolean(task.prompt))
      setForm({
        title: task.title,
        description: task.description ?? '',
        prompt: task.prompt ?? '',
        projectId: task.projectId,
        milestoneId: task.milestoneId ?? '',
        status: task.status,
        priority: task.priority,
        assignee: task.assignee,
        due: task.due,
        github: task.github?.ref ?? '',
      })
    } else {
      setWantPrompt(false)
      setForm(emptyForm(defaultProjectId, profile, projects, defaultMilestoneId))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task, defaultProjectId, defaultMilestoneId])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  const runAI = async (sourceText = aiInput) => {
    const clean = sourceText.trim()
    if (!clean) {
      setError('Paste a prompt, client note, or issue first to generate a task.')
      return
    }
    setError('')
    setAiBusy(true)

    if (getAuthToken()) {
      try {
        const selectedProject = projects.find((p) => p.id === form.projectId)
        const res = await assistantService.draftTask({
          prompt: clean,
          projectName: selectedProject?.name || '',
        })
        const drafted = res?.task || {}
        setForm((current) => ({
          ...current,
          title: drafted.title || current.title,
          description: drafted.description || current.description,
          priority: drafted.priority || current.priority,
          status: drafted.status || current.status,
          due: drafted.due || current.due,
          github: drafted.github || current.github,
        }))
        setAiFilled(true)
        toast('Task drafted by Groq AI', 'success')
      } catch (err) {
        setError(err.message)
        toast('AI draft failed', 'error', err.message)
      } finally {
        setAiBusy(false)
      }
      return
    }

    setTimeout(() => {
      const parsed = parseTaskWithMockAI(clean)
      setForm((current) => ({
        ...current,
        title: parsed.title || current.title,
        description: parsed.description,
        priority: parsed.priority,
        status: parsed.status,
        due: parsed.due,
        github: parsed.github || current.github,
      }))
      setAiBusy(false)
      setAiFilled(true)
      toast('Task fields drafted by AI (mock)', 'success')
    }, 320)
  }

  const generateAgentPrompt = async (currentForm = form) => {
    const cleanTitle = (currentForm.title || '').trim()
    const cleanDesc = (currentForm.description || '').trim()
    if (!cleanTitle && !cleanDesc) {
      toast('Add a title or description first', 'error', 'Enter what the task is about so we can generate a coding prompt.')
      return
    }
    const selectedProject = projects.find((p) => p.id === currentForm.projectId)
    const selectedMilestone = selectedProject?.milestones?.find((m) => m.id === currentForm.milestoneId)
    const params = {
      title: cleanTitle,
      description: cleanDesc,
      projectId: currentForm.projectId || '',
      projectName: selectedProject?.name || '',
      milestoneLabel: selectedMilestone?.label || '',
      priority: currentForm.priority || '',
    }

    if (!getAuthToken()) {
      setForm((cur) => ({ ...cur, prompt: buildFallbackAgentPrompt(params) }))
      toast('Coding prompt generated', 'success')
      return
    }

    setPromptBusy(true)
    try {
      const res = await assistantService.draftAgentPrompt(params)
      if (res?.prompt) {
        setForm((cur) => ({ ...cur, prompt: res.prompt }))
        toast('Coding prompt generated', 'success')
      }
    } catch {
      setForm((cur) => ({ ...cur, prompt: buildFallbackAgentPrompt(params) }))
      toast('Generated template prompt', 'neutral', 'AI unavailable — filled a structured coding prompt instead.')
    } finally {
      setPromptBusy(false)
    }
  }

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
      prompt: wantPrompt && form.prompt.trim() ? form.prompt.trim() : null,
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
      description={
        getAuthToken()
          ? task ? 'Changes are saved to your Tusk workspace.' : 'Add a task to any project in your workspace.'
          : task ? 'Changes stay in this browser session.' : 'Add a task to any project in the demo workspace.'
      }
      size="lg"
      footer={
        <>
          {task ? (
            confirmDelete ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="muted" style={{ fontSize: 12.5 }}>Delete this task?</span>
                <Button
                  variant="ghost-danger"
                  icon={Trash2}
                  onClick={() => {
                    deleteTask(task.id)
                    setConfirmDelete(false)
                    onClose()
                  }}
                >
                  Confirm delete
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>Keep</Button>
              </div>
            ) : (
              <Button
                variant="ghost-danger"
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            )
          ) : null}
          <span className="modal__footer-spacer" />
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="task-form">{task ? 'Save changes' : 'Create task'}</Button>
        </>
      }
    >
      <form id="task-form" className="form" onSubmit={submit}>
        {!task ? (
          <div className="task-ai">
            <div className="task-ai__head">
              <span className="task-ai__title">
                <Sparkles size={14} aria-hidden="true" />
                AI Task Assistant
              </span>
              <span className="task-ai__badge">{getAuthToken() ? 'Groq AI' : 'Mock Gen AI'}</span>
            </div>
            <p className="task-ai__hint">
              Paste a client message, bug report, or rough note — I’ll fill the title, description, priority, and due date.
            </p>
            <textarea
              className="input input--textarea task-ai__input"
              rows={2}
              value={aiInput}
              onChange={(event) => setAiInput(event.target.value)}
              placeholder="Paste notes or prompt here…"
              aria-label="Paste text for AI task assistant"
            />
            <div className="task-ai__foot">
              <div className="task-ai__samples" role="group" aria-label="Try an example">
                {AI_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    className="task-ai__sample"
                    onClick={() => {
                      setAiInput(sample.text)
                      runAI(sample.text)
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={Wand2}
                disabled={aiBusy}
                onClick={() => runAI()}
              >
                {aiBusy ? 'Drafting…' : aiFilled ? 'Re-draft' : 'Generate task'}
              </Button>
            </div>
          </div>
        ) : null}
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
        <AiIssueCard
          error={error}
          onRetry={aiInput.trim() ? () => runAI() : undefined}
          onBeforeNavigate={onClose}
        />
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
        <Switch
          checked={wantPrompt}
          onChange={(checked) => {
            setWantPrompt(checked)
            if (!checked) {
              setForm((current) => ({ ...current, prompt: '' }))
            } else if (!form.prompt.trim() && (form.title.trim() || form.description.trim())) {
              void generateAgentPrompt(form)
            }
          }}
          label="Do you want a prompt for this?"
          hint="Auto-generates a ready-to-paste coding prompt for your AI agent."
        />
        {wantPrompt ? (
          <Field label="Coding agent prompt" htmlFor="task-prompt">
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginBottom: 6 }}>
              {form.prompt.trim() ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Copy}
                  onClick={() => {
                    navigator.clipboard?.writeText(form.prompt)
                    toast('Prompt copied', 'success')
                  }}
                >
                  Copy
                </Button>
              ) : null}
              <Button
                variant="secondary"
                size="sm"
                icon={Wand2}
                disabled={promptBusy}
                onClick={() => generateAgentPrompt(form)}
              >
                {promptBusy ? 'Generating…' : form.prompt.trim() ? 'Regenerate prompt' : 'Generate prompt'}
              </Button>
            </div>
            <textarea
              id="task-prompt"
              className="input input--textarea"
              rows={5}
              value={form.prompt}
              onChange={set('prompt')}
              placeholder={promptBusy ? 'Generating coding prompt…' : 'Generated coding prompt will appear here (editable)…'}
            />
          </Field>
        ) : null}
        <div className="form-grid">
          <Field label="Project" htmlFor="task-project">
            <Select
              id="task-project"
              value={form.projectId}
              onChange={(value) => setForm((current) => ({ ...current, projectId: value, milestoneId: '' }))}
              options={projects.map((project) => ({ value: project.id, label: project.name }))}
            />
          </Field>
          <Field label="Milestone" htmlFor="task-milestone">
            <Select
              id="task-milestone"
              value={form.milestoneId}
              onChange={(value) => setForm((current) => ({ ...current, milestoneId: value }))}
              options={[
                { value: '', label: 'No milestone' },
                ...((projects.find((p) => p.id === form.projectId)?.milestones || []).map((m) => ({
                  value: m.id,
                  label: m.label,
                }))),
              ]}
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
            <DatePicker
              id="task-due"
              value={form.due}
              onChange={(due) => setForm((current) => ({ ...current, due }))}
              placeholder="Pick a due date"
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

export function TaskStatusSelect({ task, onChange }) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const tone = STATUS_TONE[task.status] || 'gray'

  const toggle = (event) => {
    event.stopPropagation()
    if (!open) {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) {
        const menuW = 168
        const menuH = 164
        const spaceBelow = window.innerHeight - rect.bottom
        const top = spaceBelow >= menuH + 8 ? rect.bottom + 6 : Math.max(8, rect.top - menuH - 6)
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuW - 8))
        setCoords({ top, left })
      }
    }
    setOpen((prev) => !prev)
  }

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (triggerRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onScroll = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`status-select status-select--${tone} ${open ? 'is-open' : ''}`}
        onClick={toggle}
        aria-label={`Change status for ${task.title}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`status-select__dot status-select__dot--${tone}`} aria-hidden="true" />
        <span className="status-select__label">{task.status}</span>
        <ChevronDown size={12} aria-hidden="true" className="status-select__chev" />
      </button>
      {createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              ref={menuRef}
              className="status-menu"
              role="listbox"
              aria-label={`Status for ${task.title}`}
              style={{ top: coords.top, left: coords.left }}
              initial={{ opacity: 0, y: -5, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.13 }}
              onClick={(event) => event.stopPropagation()}
            >
              {taskStatuses.map((status) => {
                const itemTone = STATUS_TONE[status] || 'gray'
                const active = status === task.status
                return (
                  <button
                    key={status}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`status-menu__item ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      onChange(status)
                      setOpen(false)
                    }}
                  >
                    {status === 'Completed' ? (
                      <CircleDot size={13} aria-hidden="true" className={`status-menu__icon status-menu__icon--${itemTone}`} />
                    ) : (
                      <Circle size={13} aria-hidden="true" className={`status-menu__icon status-menu__icon--${itemTone}`} />
                    )}
                    <span>{status}</span>
                    {active ? <Check size={13} aria-hidden="true" className="status-menu__check" /> : null}
                  </button>
                )
              })}
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}

export function TaskRow({
  task,
  project,
  onOpen,
  onStatusChange,
  dense = false,
  selectable = false,
  selected = false,
  onToggleSelect,
}) {
  const { profile, deleteTask } = useApp()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const person = assignee(task.assignee, profile)
  const due = dueState(task)
  const overdue = isOverdue(task.due, task.status)
  return (
    <div className={`task-row ${dense ? 'task-row--dense' : ''}`} style={selected ? { background: 'var(--blue-soft, rgba(37, 99, 235, 0.06))' } : undefined}>
      <div className="task-row__main">
        {selectable ? (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect?.(task.id)}
            aria-label={`Select ${task.title}`}
            style={{ width: 15, height: 15, accentColor: 'var(--blue)', cursor: 'pointer', flexShrink: 0 }}
          />
        ) : null}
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
        {confirmingDelete ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Button
              variant="ghost-danger"
              size="sm"
              onClick={(event) => {
                event.stopPropagation()
                deleteTask(task.id)
              }}
            >
              Delete?
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={(event) => {
                event.stopPropagation()
                setConfirmingDelete(false)
              }}
            >
              Keep
            </Button>
          </span>
        ) : (
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28, color: 'var(--text-tertiary)' }}
            title={`Delete ${task.title}`}
            aria-label={`Delete ${task.title}`}
            onClick={(event) => {
              event.stopPropagation()
              setConfirmingDelete(true)
            }}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}

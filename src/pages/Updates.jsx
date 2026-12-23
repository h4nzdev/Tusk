import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  Eye,
  FileText,
  ImagePlus,
  PenLine,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { formatDateTime, formatDate } from '../lib/derive'
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  Segmented,
  Select,
} from '../components/ui'
import { UpdateBody, UpdateCard } from '../components/UpdateCard'

export function Updates() {
  const { updates, projects, editUpdate } = useApp()
  const { navigate } = useRouter()
  const [query, setQuery] = useState('')
  const [projectFilter, setProjectFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return updates
      .filter((update) => {
        const matchesTerm =
          !term ||
          `${update.title} ${update.summary}`.toLowerCase().includes(term) ||
          (projects.find((project) => project.id === update.projectId)?.name ?? '').toLowerCase().includes(term)
        const matchesProject = projectFilter === 'all' || update.projectId === projectFilter
        const matchesStatus = statusFilter === 'all' || update.status === statusFilter
        return matchesTerm && matchesProject && matchesStatus
      })
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  }, [updates, projects, query, projectFilter, statusFilter])

  const published = updates.filter((update) => update.status === 'published').length
  const drafts = updates.filter((update) => update.status === 'draft').length

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Client communication</p>
          <h1 className="page-title">Updates</h1>
          <p className="page-head__desc">
            Developer-written progress notes. Publish when the client should see it.
          </p>
        </div>
        <div className="page-head__actions">
          <Button variant="primary" icon={PenLine} onClick={() => navigate('/updates/new')}>New update</Button>
        </div>
      </header>

      <div className="mini-stats">
        <div className="mini-stat">
          <span className="mini-stat__label">Published</span>
          <span className="mini-stat__value tabular">{published}</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat__label">Drafts</span>
          <span className="mini-stat__value tabular">{drafts}</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat__label">Projects covered</span>
          <span className="mini-stat__value tabular">{new Set(updates.map((u) => u.projectId)).size}</span>
        </div>
        <div className="mini-stat mini-stat--wide">
          <span className="mini-stat__label">Last published</span>
          <span className="mini-stat__value mini-stat__value--small">
            {formatDate(
              [...updates].filter((u) => u.publishedAt).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))[0]?.publishedAt,
              { withYear: true },
            )}
          </span>
        </div>
      </div>

      <div className="toolbar">
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search updates"
            aria-label="Search updates"
          />
        </label>
        <div className="filter-chips" role="group" aria-label="Filter by status">
          {[
            ['all', 'All'],
            ['published', 'Published'],
            ['draft', 'Drafts'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`chip ${statusFilter === value ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(value)}
              aria-pressed={statusFilter === value}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="toolbar__right">
          <span className="toolbar__label">Project</span>
          <Select
            value={projectFilter}
            onChange={setProjectFilter}
            options={[
              { value: 'all', label: 'All projects' },
              ...projects.map((project) => ({ value: project.id, label: project.name })),
            ]}
            aria-label="Filter updates by project"
          />
        </div>
      </div>

      <div className="updates-list">
        <AnimatePresence initial={false}>
          {filtered.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No updates found"
              description="Adjust the filters, or write the first update for this project."
              action={<Button variant="secondary" onClick={() => navigate('/updates/new')}>Write an update</Button>}
            />
          ) : (
            filtered.map((update) => (
              <motion.div
                key={update.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ type: 'spring', stiffness: 300, damping: 32 }}
              >
                <UpdateCard
                  update={update}
                  project={projects.find((project) => project.id === update.projectId)}
                  onOpen={(item) => navigate(`/updates/${item.id}/edit`)}
                  onPublish={(item) => {
                    editUpdate(item.id, {}, 'published')
                  }}
                />
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function splitLines(value) {
  return value
    .split('\n')
    .map((line) => line.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean)
}

function wordsOf(values) {
  return [values.title, values.summary, ...values.completed, ...values.inProgress, ...values.blockers]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length
}

export function UpdateEditor({ updateId }) {
  const { projects, tasks, updates, addUpdate, editUpdate, updateTask, toggleMilestone, toast, profile } = useApp()
  const { navigate, query } = useRouter()
  const existing = updates.find((item) => item.id === updateId)
  const isNew = !updateId
  const defaultProject = existing?.projectId ?? query.project ?? projects[0]?.id ?? ''

  const [form, setForm] = useState(() => ({
    projectId: defaultProject,
    milestoneId: existing?.milestoneId ?? '',
    title: existing?.title ?? '',
    summary: existing?.summary ?? '',
    completed: (existing?.completed ?? []).join('\n'),
    inProgress: (existing?.inProgress ?? []).join('\n'),
    blockers: (existing?.blockers ?? []).join('\n'),
    githubRefs: (existing?.githubRefs ?? []).join(', '),
    attachments: existing?.attachments ?? [],
    relatedTaskIds: existing?.relatedTaskIds ?? [],
  }))
  const [taskOverrides, setTaskOverrides] = useState({})
  const [milestoneOverrides, setMilestoneOverrides] = useState({})
  const [taskMilestoneFilter, setTaskMilestoneFilter] = useState(() => existing?.milestoneId || 'all')
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState('write')
  const [error, setError] = useState('')
  const [confirmPublish, setConfirmPublish] = useState(false)

  if (updateId && !existing) {
    return (
      <div className="page">
        <EmptyState
          icon={FileText}
          title="Update not found"
          description="It may have been removed from this demo session."
          action={<Button variant="secondary" onClick={() => navigate('/updates')}>Back to updates</Button>}
        />
      </div>
    )
  }

  if (!existing && projects.length === 0) {
    return (
      <div className="page">
        <EmptyState icon={FileText} title="Create a project first" description="An update needs a project. Create one, then write the first update." action={<Button variant="primary" onClick={() => navigate('/projects')}>Go to projects</Button>} />
      </div>
    )
  }

  const project = projects.find((item) => item.id === form.projectId)
  const milestones = Array.isArray(project?.milestones) ? project.milestones : []
  const activeMilestone = milestones.find((m) => m.id === form.milestoneId) ?? null
  const projectTasksAll = tasks.filter((task) => task.projectId === form.projectId)
  const unassignedTaskCount = projectTasksAll.filter((task) => !task.milestoneId).length
  const allProjectTasks = projectTasksAll.filter((task) => {
    if (taskMilestoneFilter === 'all') return true
    if (taskMilestoneFilter === '__none__') return !task.milestoneId
    return task.milestoneId === taskMilestoneFilter
  })
  const isTaskInitiallyDone = (t) => t.status === 'Completed' || t.status === 'Done'
  const isTaskEffectivelyDone = (t) =>
    taskOverrides[t.id] !== undefined ? taskOverrides[t.id] === 'Completed' : isTaskInitiallyDone(t)
  const isMilestoneEffectivelyDone = (m) =>
    milestoneOverrides[m.id] !== undefined ? Boolean(milestoneOverrides[m.id]) : Boolean(m.done)

  // Open tasks first so unfinished items are easiest to check off while writing the update
  const checklistTasks = [...allProjectTasks].sort(
    (a, b) => Number(isTaskInitiallyDone(a)) - Number(isTaskInitiallyDone(b)),
  )
  const completedTasks = projectTasksAll.filter(isTaskEffectivelyDone)
  const pendingTaskChanges = Object.entries(taskOverrides)
  const pendingMilestoneChanges = Object.entries(milestoneOverrides)
  const pendingProgressCount = pendingTaskChanges.length + pendingMilestoneChanges.length
  const effectiveMilestonesDone = milestones.filter(isMilestoneEffectivelyDone).length
  const effectiveTasksDone = allProjectTasks.filter(isTaskEffectivelyDone).length
  const checklistMilestoneOptions = [
    { value: 'all', label: `All milestones (${projectTasksAll.length})` },
    ...milestones.map((m) => ({
      value: m.id,
      label: `${m.label} (${projectTasksAll.filter((t) => t.milestoneId === m.id).length})`,
    })),
    ...(unassignedTaskCount > 0 ? [{ value: '__none__', label: `No milestone (${unassignedTaskCount})` }] : []),
  ]

  const toggleChecklistTask = (task) => {
    const nextDone = !isTaskEffectivelyDone(task)
    const originalDone = isTaskInitiallyDone(task)
    setTaskOverrides((cur) => {
      const copy = { ...cur }
      if (nextDone === originalDone) delete copy[task.id]
      else copy[task.id] = nextDone ? 'Completed' : 'To do'
      return copy
    })
    if (nextDone) {
      setForm((current) => {
        const hasLine = splitLines(current.completed).some(
          (line) => line.toLowerCase() === task.title.trim().toLowerCase(),
        )
        const nextRelated = current.relatedTaskIds.includes(task.id)
          ? current.relatedTaskIds
          : [...current.relatedTaskIds, task.id]
        return {
          ...current,
          relatedTaskIds: nextRelated,
          completed: hasLine
            ? current.completed
            : current.completed.trim()
              ? `${current.completed.trim()}\n${task.title}`
              : task.title,
        }
      })
    }
  }

  const toggleChecklistMilestone = (milestone) => {
    const nextDone = !isMilestoneEffectivelyDone(milestone)
    const originalDone = Boolean(milestone.done)
    setMilestoneOverrides((cur) => {
      const copy = { ...cur }
      if (nextDone === originalDone) delete copy[milestone.id]
      else copy[milestone.id] = nextDone
      return copy
    })
    if (nextDone) {
      const lineText = `Completed milestone: ${milestone.label}`
      setForm((current) => {
        const hasLine = splitLines(current.completed).some(
          (line) => line.toLowerCase().includes(milestone.label.trim().toLowerCase()),
        )
        return {
          ...current,
          completed: hasLine
            ? current.completed
            : current.completed.trim()
              ? `${current.completed.trim()}\n${lineText}`
              : lineText,
        }
      })
    }
  }

  const values = {
    projectId: form.projectId,
    milestoneId: form.milestoneId,
    title: form.title,
    summary: form.summary,
    completed: splitLines(form.completed),
    inProgress: splitLines(form.inProgress),
    blockers: splitLines(form.blockers),
    githubRefs: form.githubRefs.split(',').map((ref) => ref.trim()).filter(Boolean),
    attachments: form.attachments,
    relatedTaskIds: form.relatedTaskIds,
  }
  const wordCount = wordsOf(values)

  const applyPendingProgression = async () => {
    if (!project) return
    let tasksUpdated = 0
    let milestonesUpdated = 0

    for (const [taskId, nextStatus] of pendingTaskChanges) {
      const target = tasks.find((t) => t.id === taskId)
      if (!target) continue
      const targetDone = nextStatus === 'Completed'
      if (targetDone !== isTaskInitiallyDone(target)) {
        await updateTask(taskId, { status: nextStatus })
        tasksUpdated += 1
      }
    }

    for (const [milestoneId, nextDone] of pendingMilestoneChanges) {
      const ms = milestones.find((m) => m.id === milestoneId)
      if (!ms) continue
      if (Boolean(ms.done) !== Boolean(nextDone)) {
        await toggleMilestone(project.id, milestoneId)
        milestonesUpdated += 1
      }
    }

    setTaskOverrides({})
    setMilestoneOverrides({})

    if (tasksUpdated > 0 || milestonesUpdated > 0) {
      const bits = []
      if (tasksUpdated) bits.push(`${tasksUpdated} task${tasksUpdated === 1 ? '' : 's'}`)
      if (milestonesUpdated) bits.push(`${milestonesUpdated} milestone${milestonesUpdated === 1 ? '' : 's'}`)
      toast('Project progression synced', 'success', `Updated ${bits.join(' & ')} along with your update.`)
    }
  }

  const save = async (status) => {
    if (saving) return
    if (!form.projectId) {
      setError('Select a project before saving this update.')
      setMode('write')
      return
    }
    if (!form.title.trim()) {
      setError('Add a title before saving.')
      setMode('write')
      return
    }
    if (status === 'published' && !form.summary.trim()) {
      setError('Add a summary before publishing — it is the first thing the client reads.')
      setMode('write')
      return
    }
    setError('')
    setSaving(true)
    try {
      if (existing) {
        await editUpdate(existing.id, values, status)
        await applyPendingProgression()
        if (status === 'published') navigate('/updates')
        return
      }
      const created = await addUpdate(values, status)
      if (!created) return
      await applyPendingProgression()
      if (status === 'published') navigate('/updates')
      else navigate(`/updates/${created.id}/edit`)
    } finally {
      setSaving(false)
    }
  }

  const publishClick = () => {
    if (!form.title.trim() || !form.summary.trim()) {
      setError('A title and summary are required to publish.')
      setMode('write')
      return
    }
    setError('')
    setConfirmPublish(true)
  }

  const addAttachment = () => {
    setForm((current) => ({
      ...current,
      attachments: [...current.attachments, `screenshot-${current.attachments.length + 1}.png`],
    }))
    toast('Placeholder added', 'success', 'No image was uploaded.')
  }

  const previewUpdate = {
    ...values,
    author: existing?.author ?? profile?.name ?? 'You',
    status: existing?.status ?? 'draft',
    publishedAt: existing?.publishedAt ?? null,
    updatedAt: new Date().toISOString(),
  }

  return (
    <div className="page page--editor">
      <div className="editor-top">
        <div className="editor-top__right">
          <Badge tone={existing?.status === 'published' ? 'green' : 'orange'} dot>
            {existing?.status === 'published' ? 'Published' : 'Draft'}
          </Badge>
          <span className="editor-top__meta">
            {existing ? `Edited ${formatDateTime(existing.updatedAt)}` : 'Not saved yet'}
          </span>
          <Segmented
            label="Editor mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'write', label: 'Write' },
              { value: 'preview', label: 'Preview' },
            ]}
          />
          <Button variant="secondary" disabled={saving} onClick={() => save('draft')}>
            {saving ? 'Saving…' : pendingProgressCount ? `Save draft (+${pendingProgressCount})` : 'Save draft'}
          </Button>
          <Button variant="primary" icon={Send} disabled={saving} onClick={publishClick}>
            {pendingProgressCount ? `Publish (+${pendingProgressCount})` : 'Publish'}
          </Button>
        </div>
      </div>

      {error ? <p className="form__error" role="alert">{error}</p> : null}

      <div className="editor-layout">
        <div className={`editor-canvas ${mode === 'preview' ? 'is-preview' : ''}`}>
          {mode === 'write' ? (
            <>
              <input
                className="editor-title"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Update title"
                aria-label="Update title"
                autoFocus={isNew}
              />
              <p className="editor-byline">
                {project?.client} · {project?.name} · Draft in this browser
              </p>

              <label className="editor-block">
                <span className="editor-block__label">Summary</span>
                <textarea
                  className="editor-textarea editor-textarea--summary"
                  rows={3}
                  value={form.summary}
                  onChange={(event) => setForm({ ...form, summary: event.target.value })}
                  placeholder="One short paragraph the client can read in ten seconds."
                />
              </label>

              {[
                ['completed', 'What was completed', 'One item per line. These become bullets in the published update.'],
                ['inProgress', 'Currently in progress', 'Work the client should expect to move this week.'],
                ['blockers', 'Blockers & pending work', 'Anything waiting on the client, a vendor, or another team.'],
              ].map(([key, label, hint]) => {
                const suggestions =
                  key === 'completed'
                    ? completedTasks.filter((task) => !form.completed.toLowerCase().includes(task.title.toLowerCase()))
                    : []
                return (
                  <div className="editor-block" key={key}>
                    <label className="editor-block__label" htmlFor={`update-${key}`}>
                      {label}
                      <span className="editor-block__hint">{hint}</span>
                    </label>
                    <textarea
                      id={`update-${key}`}
                      className="editor-textarea"
                      rows={4}
                      value={form[key]}
                      onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                      placeholder="Start typing…"
                    />
                    {key === 'completed' && suggestions.length > 0 ? (
                      <div className="editor-suggest">
                        <p className="editor-suggest__title">Completed tasks suggestion</p>
                        <p className="editor-suggest__hint">These tasks are done. Click one to add it.</p>
                        <div className="editor-suggest__list">
                          {suggestions.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              className="editor-suggest__item"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  completed: current.completed.trim()
                                    ? `${current.completed.trim()}\n${task.title}`
                                    : task.title,
                                }))
                              }
                            >
                              <span className="editor-suggest__plus" aria-hidden="true">+</span>
                              <span>{task.title}</span>
                            </button>
                          ))}
                          {suggestions.length > 1 ? (
                            <button
                              type="button"
                              className="editor-suggest__item editor-suggest__item--all"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  completed: [
                                    ...splitLines(current.completed),
                                    ...suggestions.map((task) => task.title),
                                  ].join('\n'),
                                }))
                              }
                            >
                              <span className="editor-suggest__plus" aria-hidden="true">+</span>
                              <span>Add all completed tasks</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )
              })}

              <div className="editor-attachments">
                <div className="editor-block__label">
                  Attachments
                  <span className="editor-block__hint">Placeholders only — uploads need storage integration.</span>
                </div>
                <div className="attachment-grid">
                  {form.attachments.map((name) => (
                    <div className="attachment-tile" key={name}>
                      <span className="attachment-tile__thumb"><ImagePlus size={16} aria-hidden="true" /></span>
                      <span className="attachment-tile__name">{name}</span>
                      <button
                        type="button"
                        className="attachment-tile__remove"
                        aria-label={`Remove ${name}`}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            attachments: current.attachments.filter((item) => item !== name),
                          }))
                        }
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="attachment-add" onClick={addAttachment}>
                    <ImagePlus size={16} aria-hidden="true" />
                    Add screenshot
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="editor-preview">
              <span className="editor-preview__label"><Eye size={13} aria-hidden="true" /> Client preview</span>
              <h1 className="editor-preview__title">{form.title || 'Untitled update'}</h1>
              <p className="editor-preview__meta">
                {project?.name} · {project?.client}
                {activeMilestone ? ` · ${activeMilestone.label}` : ''}
              </p>
              <UpdateBody update={previewUpdate} />
            </div>
          )}
        </div>

        <aside className="editor-side">
          <div className="card card--flush">
            <h3 className="card__title">Details</h3>
            <Field label="Project" htmlFor="update-project">
              <Select
                id="update-project"
                value={form.projectId}
                onChange={(value) => {
                  setTaskOverrides({})
                  setMilestoneOverrides({})
                  setTaskMilestoneFilter('all')
                  setForm((current) => ({ ...current, projectId: value, milestoneId: '', relatedTaskIds: [] }))
                }}
                options={projects.map((item) => ({ value: item.id, label: item.name }))}
              />
            </Field>
            <Field label="Milestone" htmlFor="update-milestone">
              <Select
                id="update-milestone"
                value={form.milestoneId}
                onChange={(value) => {
                  setTaskMilestoneFilter(value || 'all')
                  setForm((current) => ({ ...current, milestoneId: value }))
                }}
                options={[
                  { value: '', label: 'General (no milestone)' },
                  ...milestones.map((m) => ({ value: m.id, label: m.label })),
                ]}
              />
            </Field>
            <Field label="GitHub references" htmlFor="update-github" hint="Comma separated, shown as mock chips.">
              <input
                id="update-github"
                className="input"
                value={form.githubRefs}
                onChange={(event) => setForm({ ...form, githubRefs: event.target.value })}
                placeholder="PR #184, Issue #191"
              />
            </Field>
            <div className="editor-side__stats">
              <span>{wordCount} words</span>
              <span>{values.completed.length + values.inProgress.length + values.blockers.length} bullets</span>
            </div>
          </div>

          <div className="card card--flush">
            <div className="editor-prog__head">
              <h3 className="card__title" style={{ margin: 0 }}>Milestones</h3>
              <Badge tone={milestones.length && effectiveMilestonesDone === milestones.length ? 'green' : 'blue'}>
                {effectiveMilestonesDone}/{milestones.length}
              </Badge>
            </div>
            <p className="card__desc">
              Check off milestones you completed — progress updates automatically when you save or publish.
            </p>
            <ul className="task-picker">
              {milestones.map((ms) => {
                const done = isMilestoneEffectivelyDone(ms)
                const pending = milestoneOverrides[ms.id] !== undefined
                return (
                  <li key={ms.id}>
                    <button
                      type="button"
                      className={`task-picker__item ${done ? 'is-checked' : ''} ${pending ? 'is-pending' : ''}`}
                      onClick={() => toggleChecklistMilestone(ms)}
                      aria-pressed={done}
                    >
                      <span className="task-picker__box" aria-hidden="true">
                        {done ? <Check size={11} /> : null}
                      </span>
                      <span className="task-picker__title">{ms.label}</span>
                      {pending ? (
                        <Badge tone={done ? 'green' : 'orange'}>{done ? 'Mark done' : 'Reopen'}</Badge>
                      ) : ms.done ? (
                        <span className="editor-prog__done-tag">Done</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
              {milestones.length === 0 ? <li className="muted">No milestones in this project yet.</li> : null}
            </ul>
          </div>

          <div className="card card--flush">
            <div className="editor-prog__head">
              <h3 className="card__title" style={{ margin: 0 }}>Tasks checklist</h3>
              <Badge tone={allProjectTasks.length && effectiveTasksDone === allProjectTasks.length ? 'green' : 'blue'}>
                {effectiveTasksDone}/{allProjectTasks.length}
              </Badge>
            </div>
            <p className="card__desc">
              Click tasks to mark them Completed &amp; add them to “What was completed” in one step.
            </p>
            {milestones.length > 0 ? (
              <div style={{ margin: '6px 0 8px' }}>
                <Select
                  id="checklist-milestone-filter"
                  aria-label="Filter tasks checklist by milestone"
                  value={taskMilestoneFilter}
                  onChange={setTaskMilestoneFilter}
                  options={checklistMilestoneOptions}
                />
              </div>
            ) : null}
            <ul className="task-picker task-picker--scroll">
              {checklistTasks.map((task) => {
                const done = isTaskEffectivelyDone(task)
                const pending = taskOverrides[task.id] !== undefined
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      className={`task-picker__item ${done ? 'is-checked' : ''} ${pending ? 'is-pending' : ''}`}
                      onClick={() => toggleChecklistTask(task)}
                      aria-pressed={done}
                    >
                      <span className="task-picker__box" aria-hidden="true">
                        {done ? <Check size={11} /> : null}
                      </span>
                      <span className="task-picker__title">{task.title}</span>
                      {pending ? (
                        <Badge tone={done ? 'green' : 'orange'}>{done ? 'Mark done' : 'Reopen'}</Badge>
                      ) : isTaskInitiallyDone(task) ? (
                        <span className="editor-prog__done-tag">Done</span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
              {checklistTasks.length === 0 ? (
                <li className="muted">
                  {taskMilestoneFilter === 'all' ? 'No tasks in this project yet.' : 'No tasks in this milestone.'}
                </li>
              ) : null}
            </ul>
            {pendingProgressCount > 0 ? (
              <p className="card__footnote" style={{ color: 'var(--green)' }}>
                {pendingProgressCount} progression change{pendingProgressCount === 1 ? '' : 's'} queued — will apply when you click Save draft or Publish.
              </p>
            ) : (
              <p className="card__footnote">
                Checking items here syncs your update and project progress together.
              </p>
            )}
            {isNew ? (
              <Button variant="secondary" icon={Plus} className="editor-side__new" onClick={() => navigate('/updates/new?project=' + form.projectId)}>
                Start another
              </Button>
            ) : null}
          </div>
        </aside>
      </div>

      <Modal
        open={confirmPublish}
        onClose={() => setConfirmPublish(false)}
        title="Publish this update?"
        description="Published updates appear in the mock client view."
        footer={
          <>
            <span className="modal__footer-spacer" />
            <Button variant="secondary" onClick={() => setConfirmPublish(false)}>Keep editing</Button>
            <Button
              variant="primary"
              icon={Send}
              onClick={() => {
                setConfirmPublish(false)
                save('published')
              }}
            >
              Publish update
            </Button>
          </>
        }
      >
        <div className="publish-summary">
          <p className="publish-summary__title">{form.title || 'Untitled update'}</p>
          <p className="muted">{project?.name} · {project?.client}</p>
          <ul className="publish-summary__list">
            <li><Check size={13} aria-hidden="true" /> Visible to clients in the Client Portal &amp; sent by email if configured</li>
            <li><Check size={13} aria-hidden="true" /> Included in the project assistant &amp; Live Analysis context</li>
            {pendingProgressCount > 0 ? (
              <li>
                <Check size={13} aria-hidden="true" /> Will also sync{' '}
                {pendingTaskChanges.length > 0 ? `${pendingTaskChanges.length} task${pendingTaskChanges.length === 1 ? '' : 's'}` : ''}
                {pendingTaskChanges.length > 0 && pendingMilestoneChanges.length > 0 ? ' & ' : ''}
                {pendingMilestoneChanges.length > 0 ? `${pendingMilestoneChanges.length} milestone${pendingMilestoneChanges.length === 1 ? '' : 's'}` : ''}
              </li>
            ) : null}
          </ul>
        </div>
      </Modal>
    </div>
  )
}

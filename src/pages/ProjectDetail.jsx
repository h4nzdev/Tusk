import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FolderClosed,
  GitBranch,
  GripVertical,
  ListChecks,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { assistantService, getAuthToken } from '../services'
import {
  isOverdue,
  openTasks,
  projectProgress,
  PROJECT_TONE,
  STATUS_TONE,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { Badge, Button, ConfirmModal, DemoTag, EmptyState, Progress, Ring, SectionHeader } from '../components/ui'
import { TaskDialog, TaskRow } from '../components/TaskParts'
import { UpdateCard } from '../components/UpdateCard'
import { AssistantChat } from '../components/AssistantChat'
import { ProjectChat } from '../components/ProjectChat'
import { SharePanel } from '../components/SharePanel'
import { GithubActivity } from './GithubActivity'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'updates', label: 'Updates' },
  { id: 'chat', label: 'Client chat' },
  { id: 'github', label: 'GitHub Activity' },
  { id: 'assistant', label: 'AI Assistant' },
  { id: 'sharing', label: 'Sharing' },
]

export function ProjectDetail({ projectId, tab = 'overview' }) {
  const { projects, tasks, updates, sharing, messages, updateTask, toggleMilestone, addMilestone, removeMilestone, reorderMilestones, addTasksToMilestone, deleteProject, hasPaidPlan, toast } = useApp()
  const { navigate } = useRouter()
  const project = projects.find((item) => item.id === projectId)
  const [taskOpen, setTaskOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [milestoneForTask, setMilestoneForTask] = useState('')
  const [newMilestone, setNewMilestone] = useState('')
  const [bulkMilestoneId, setBulkMilestoneId] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [bulkAiBusy, setBulkAiBusy] = useState(false)
  const [dragMilestoneId, setDragMilestoneId] = useState('')
  const [dropTargetId, setDropTargetId] = useState('')
  const [editMilestones, setEditMilestones] = useState(false)
  const [milestoneToRemove, setMilestoneToRemove] = useState(null)
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false)
  const [deletingProject, setDeletingProject] = useState(false)
  const [expandedMilestones, setExpandedMilestones] = useState(() => new Set())

  const toggleMilestoneTasks = (id) => {
    setExpandedMilestones((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const generateMilestoneTasks = async (milestone, linkedTasks) => {
    if (bulkAiBusy) return
    if (!getAuthToken()) {
      toast('Sign in to use Groq AI', 'error', 'AI task generation requires a backend session.')
      return
    }
    setBulkAiBusy(true)
    try {
      const res = await assistantService.draftTasks({
        milestoneLabel: milestone.label,
        projectName: project.name,
        projectDescription: project.description || '',
        prompt: bulkText.trim(),
        existingTitles: linkedTasks.map((t) => t.title),
      })
      const titles = Array.isArray(res?.titles) ? res.titles : []
      if (titles.length) {
        setBulkText(titles.join('\n'))
        toast(`Generated ${titles.length} tasks`, 'success', 'Review or edit, then click Add tasks.')
      }
    } catch (err) {
      toast('AI generation failed', 'error', err.message)
    } finally {
      setBulkAiBusy(false)
    }
  }

  if (!project) {
    return (
      <div className="page">
        <EmptyState
          icon={FolderClosed}
          title="Project not found"
          description="This demo project does not exist. It may have been created in another session."
          action={<Button variant="secondary" onClick={() => navigate('/projects')}>Back to projects</Button>}
        />
      </div>
    )
  }

  const projectTasks = tasksForProject(tasks, project.id)
  const stats = taskStats(projectTasks)
  const percent = projectProgress(tasks, project)
  const projectUpdates = [...updates]
    .filter((update) => update.projectId === project.id)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
  const projectMessages = messages.filter((item) => item.projectId === project.id)
  const milestones = Array.isArray(project.milestones) ? project.milestones : []
  const completedMilestones = milestones.filter((m) => m.done).length
  const overdue = projectTasks.filter((task) => isOverdue(task.due, task.status))
  const activeTab = TABS.some((item) => item.id === tab) ? tab : 'overview'
  const share = sharing[project.id]

  const openTask = (task) => {
    navigate(`/projects/${project.id}/tasks/${task.id}`)
  }

  const isChatTab = activeTab === 'chat'

  return (
    <div className={`page page--project ${isChatTab ? 'page--project-chat' : ''}`}>
      {!isChatTab ? (
        <header className="project-head">
          <div className={`project-head__mark project-head__mark--${project.accent}`} aria-hidden="true">
            {project.logo ? (
              <img src={project.logo} alt={`${project.client} logo`} className="project-head__logo" />
            ) : (
              project.name.slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="project-head__text">
            <div className="project-head__title-line">
              <h1 className="page-title">{project.name}</h1>
              {project.category ? <Badge tone="blue">{project.category}</Badge> : null}
              <Badge tone={PROJECT_TONE[project.status]} dot>{project.status}</Badge>
              {share?.enabled && !share.revoked ? <Badge tone="blue"><Users size={11} aria-hidden="true" /> Shared</Badge> : null}
            </div>
            <p className="page-head__desc">
              {project.client} · Started {project.startDate} · Target {project.dueDate}
            </p>
          </div>
          <div className="project-head__actions">
            <Button
              variant="secondary"
              icon={Share2}
              onClick={() => {
                if (!hasPaidPlan) { toast('Sharing is locked', 'error', 'Pay to share projects with your client.'); return }
                navigate(`/projects/${project.id}/sharing`)
              }}
            >
              Share
            </Button>
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => {
                if (!hasPaidPlan) { toast('Tasks are locked', 'error', 'Pay to use tasks and other features.'); return }
                setEditing(null); setTaskOpen(true)
              }}
            >
              Task
            </Button>
            <Button
              variant="primary"
              icon={FileText}
              onClick={() => {
                if (!hasPaidPlan) { toast('Updates are locked', 'error', 'Pay to write and share updates.'); return }
                navigate(`/updates/new?project=${project.id}`)
              }}
            >
              New update
            </Button>
          </div>
        </header>
      ) : null}

      <div className="project-tabs" role="tablist" aria-label="Project sections">
        {TABS.map((item) => {
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`project-tab ${active ? 'is-active' : ''}`}
              onClick={() => navigate(item.id === 'overview' ? `/projects/${project.id}` : `/projects/${project.id}/${item.id}`)}
            >
              {active ? (
                <motion.span
                  layoutId="project-tab"
                  className="project-tab__bg"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="project-tab__label">
                {item.label}
                {item.id === 'chat' && projectMessages.length > 0 ? <span className="project-tab__count">{projectMessages.length}</span> : null}
                {item.id === 'updates' ? <span className="project-tab__count">{projectUpdates.length}</span> : null}
              </span>
            </button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {activeTab === 'overview' ? (
            <div className="project-overview">
              <div className="project-overview__main">
                <section className="card">
                  <SectionHeader title="About this project" description="What the client commissioned" />
                  <p className="project-desc">{project.description}</p>
                  <div className="fact-row">
                    <div className="fact">
                      <span className="fact__label">Progress</span>
                      <span className="fact__value tabular">{percent}%</span>
                    </div>
                    <div className="fact">
                      <span className="fact__label">Tasks complete</span>
                      <span className="fact__value tabular">{stats.completed}/{stats.total}</span>
                    </div>
                    <div className="fact">
                      <span className="fact__label">Open PRs</span>
                      <span className="fact__value tabular">{project.repo.connected ? 2 : '—'}</span>
                    </div>
                    <div className="fact">
                      <span className="fact__label">Overdue</span>
                      <span className={`fact__value tabular ${overdue.length ? 'is-danger' : ''}`}>{overdue.length}</span>
                    </div>
                  </div>
                  <div className="progress-line">
                    <Progress value={percent} tone={project.accent} label="Project progress" />
                  </div>
                </section>

                <section className="card">
                  <SectionHeader
                    title="Milestones"
                    description={
                      milestones.length
                        ? editMilestones
                          ? 'Drag milestones by the handle to reorder, then click Done.'
                          : `${completedMilestones} of ${milestones.length} complete · Check off phases or add tasks under each`
                        : 'Create milestones for this project, then check them off or add tasks under each.'
                    }
                    action={
                      milestones.length > 1 ? (
                        <Button
                          variant={editMilestones ? 'primary' : 'secondary'}
                          size="sm"
                          icon={GripVertical}
                          onClick={() => {
                            setEditMilestones((value) => !value)
                            setDragMilestoneId('')
                            setDropTargetId('')
                          }}
                        >
                          {editMilestones ? 'Done' : 'Edit order'}
                        </Button>
                      ) : null
                    }
                  />
                  {milestones.length === 0 ? (
                    <p className="muted" style={{ fontSize: 13 }}>No milestones yet. Add your first milestone below.</p>
                  ) : (
                    <ol className="milestones">
                      {milestones.map((milestone) => {
                        const linked = projectTasks.filter((t) => t.milestoneId === milestone.id)
                        const linkedDone = linked.filter((t) => t.status === 'Completed').length
                        const isDone = Boolean(milestone.done)
                        const state = isDone ? 'done' : linked.length > 0 ? 'active' : 'todo'
                        const milestonePercent = isDone ? 100 : linked.length ? Math.round((linkedDone / linked.length) * 100) : 0
                        const addingBulk = bulkMilestoneId === milestone.id
                        const isDragging = dragMilestoneId === milestone.id
                        const isDropTarget = dropTargetId === milestone.id && dragMilestoneId && dragMilestoneId !== milestone.id
                        return (
                          <li
                            key={milestone.id}
                            className={`milestone milestone--${state} ${isDragging ? 'is-dragging' : ''} ${isDropTarget ? 'is-drop-target' : ''}`}
                            draggable={editMilestones}
                            onDragStart={
                              editMilestones
                                ? (event) => {
                                    setDragMilestoneId(milestone.id)
                                    event.dataTransfer.effectAllowed = 'move'
                                    event.dataTransfer.setData('text/plain', milestone.id)
                                  }
                                : undefined
                            }
                            onDragOver={
                              editMilestones
                                ? (event) => {
                                    event.preventDefault()
                                    event.dataTransfer.dropEffect = 'move'
                                    if (dropTargetId !== milestone.id) setDropTargetId(milestone.id)
                                  }
                                : undefined
                            }
                            onDragLeave={
                              editMilestones
                                ? () => {
                                    if (dropTargetId === milestone.id) setDropTargetId('')
                                  }
                                : undefined
                            }
                            onDrop={
                              editMilestones
                                ? (event) => {
                                    event.preventDefault()
                                    const fromId = dragMilestoneId || event.dataTransfer.getData('text/plain')
                                    if (fromId && fromId !== milestone.id) {
                                      reorderMilestones(project.id, fromId, milestone.id)
                                    }
                                    setDragMilestoneId('')
                                    setDropTargetId('')
                                  }
                                : undefined
                            }
                            onDragEnd={
                              editMilestones
                                ? () => {
                                    setDragMilestoneId('')
                                    setDropTargetId('')
                                  }
                                : undefined
                            }
                          >
                            {editMilestones ? (
                              <span className="milestone__drag" aria-hidden="true" title="Drag to reorder">
                                <GripVertical size={14} />
                              </span>
                            ) : null}
                            <button
                              type="button"
                              className="milestone__dot"
                              onClick={() => toggleMilestone(project.id, milestone.id)}
                              aria-label={`${isDone ? 'Unmark' : 'Mark'} ${milestone.label} complete`}
                              aria-pressed={isDone}
                            >
                              {isDone ? <CheckCircle2 size={13} aria-hidden="true" /> : null}
                            </button>
                            <div className="milestone__body">
                              <div className="milestone__top">
                                <span className="milestone__label">{milestone.label}</span>
                                <div className="milestone__btns">
                                  <button
                                    type="button"
                                    className="milestone__add-task"
                                    onClick={() => {
                                      if (!hasPaidPlan) { toast('Tasks are locked', 'error', 'Pay to add tasks.'); return }
                                      setEditing(null)
                                      setMilestoneForTask(milestone.id)
                                      setTaskOpen(true)
                                    }}
                                  >
                                    <Plus size={12} aria-hidden="true" /> Task
                                  </button>
                                  <button
                                    type="button"
                                    className="milestone__add-task"
                                    onClick={() => {
                                      if (!hasPaidPlan) { toast('Tasks are locked', 'error', 'Pay to add tasks.'); return }
                                      setBulkMilestoneId((current) => (current === milestone.id ? '' : milestone.id))
                                      setBulkText('')
                                    }}
                                    aria-expanded={addingBulk}
                                    aria-controls={`bulk-tasks-${milestone.id}`}
                                  >
                                    <ListChecks size={12} aria-hidden="true" /> Add tasks
                                  </button>
                                  <button
                                    type="button"
                                    className="milestone__remove"
                                    onClick={() => setMilestoneToRemove(milestone)}
                                    aria-label={`Remove milestone ${milestone.label}`}
                                  >
                                    ×
                                  </button>
                                </div>
                              </div>
                              <div className="milestone__meta-row">
                                <span className="milestone__meta">
                                  {milestonePercent}% · {isDone ? 'Complete' : linked.length ? 'In progress' : 'Not started'}
                                  {linked.length ? ` · ${linkedDone}/${linked.length} tasks done` : ' · No tasks yet'}
                                </span>
                                {linked.length > 0 ? (
                                  <button
                                    type="button"
                                    className="milestone__toggle-tasks"
                                    onClick={() => toggleMilestoneTasks(milestone.id)}
                                    aria-expanded={expandedMilestones.has(milestone.id)}
                                  >
                                    {expandedMilestones.has(milestone.id) ? (
                                      <>
                                        <ChevronDown size={13} aria-hidden="true" />
                                        Hide tasks
                                      </>
                                    ) : (
                                      <>
                                        <ChevronRight size={13} aria-hidden="true" />
                                        Show {linked.length} {linked.length === 1 ? 'task' : 'tasks'}
                                      </>
                                    )}
                                  </button>
                                ) : null}
                              </div>
                              {linked.length > 0 && expandedMilestones.has(milestone.id) ? (
                                <div className="milestone__tasks">
                                  {linked.map((t) => (
                                    <span
                                      key={t.id}
                                      className={`milestone__task-pill ${t.status === 'Completed' ? 'is-done' : ''}`}
                                      title={t.status}
                                    >
                                      {t.title}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                              {addingBulk ? (
                                <form
                                  id={`bulk-tasks-${milestone.id}`}
                                  className="milestone-bulk"
                                  onSubmit={(event) => {
                                    event.preventDefault()
                                    const titles = bulkText
                                      .split(/\r?\n/)
                                      .map((line) => line.trim())
                                      .filter(Boolean)
                                    if (titles.length === 0) return
                                    addTasksToMilestone({ projectId: project.id, milestoneId: milestone.id, titles })
                                    setBulkText('')
                                    setBulkMilestoneId('')
                                  }}
                                >
                                  <label className="milestone-bulk__label" htmlFor={`bulk-input-${milestone.id}`}>
                                    Add tasks to this milestone (one per line)
                                  </label>
                                  <textarea
                                    id={`bulk-input-${milestone.id}`}
                                    className="input input--textarea milestone-bulk__input"
                                    rows={4}
                                    value={bulkText}
                                    onChange={(event) => setBulkText(event.target.value)}
                                    placeholder={'Paste notes or leave blank and click Generate with AI, or type one task per line…'}
                                  />
                                  <div className="milestone-bulk__actions">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      type="button"
                                      icon={Sparkles}
                                      disabled={bulkAiBusy}
                                      onClick={() => generateMilestoneTasks(milestone, linked)}
                                    >
                                      {bulkAiBusy ? 'Generating…' : 'Generate with AI'}
                                    </Button>
                                    <span style={{ flex: 1 }} />
                                    <Button variant="secondary" size="sm" type="button" onClick={() => { setBulkMilestoneId(''); setBulkText('') }} disabled={bulkAiBusy}>
                                      Cancel
                                    </Button>
                                    <Button variant="primary" size="sm" type="submit" icon={Plus} disabled={bulkAiBusy || !bulkText.trim()}>
                                      Add tasks
                                    </Button>
                                  </div>
                                </form>
                              ) : null}
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                  <form
                    className="milestone-add"
                    onSubmit={(event) => {
                      event.preventDefault()
                      if (!newMilestone.trim()) return
                      addMilestone(project.id, newMilestone)
                      setNewMilestone('')
                    }}
                  >
                    <input
                      className="input"
                      value={newMilestone}
                      onChange={(event) => setNewMilestone(event.target.value)}
                      placeholder="Add a milestone phase…"
                      aria-label="New milestone name"
                    />
                    <Button variant="secondary" size="sm" type="submit" icon={Plus} disabled={!newMilestone.trim()}>
                      Add
                    </Button>
                  </form>
                </section>

                <section className="card">
                  <SectionHeader
                    title="Open work"
                    description={`${openTasks(projectTasks).length} tasks remaining`}
                    action={<button type="button" className="link-btn" onClick={() => navigate('/tasks')}>All tasks</button>}
                  />
                  <div className="task-group__rows">
                    {openTasks(projectTasks).slice(0, 4).map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onOpen={openTask}
                        onStatusChange={(item, status) => updateTask(item.id, { status })}
                        dense
                      />
                    ))}
                    {openTasks(projectTasks).length === 0 ? (
                      <EmptyState icon={CheckCircle2} title="No open tasks" description="Everything in this project is complete." compact />
                    ) : null}
                  </div>
                </section>

                <section className="card">
                  <SectionHeader
                    title="Latest update"
                    description="What the client last read"
                    action={<button type="button" className="link-btn" onClick={() => navigate(`/projects/${project.id}/updates`)}>History</button>}
                  />
                  {projectUpdates[0] ? (
                    <UpdateCard
                      update={projectUpdates[0]}
                      project={project}
                      onOpen={(item) => navigate(`/updates/${item.id}/edit`)}
                    />
                  ) : (
                    <EmptyState icon={FileText} title="No updates yet" description="Write the first client update for this project." compact />
                  )}
                </section>
              </div>

              <aside className="project-overview__side">
                <section className="card card--center">
                  <Ring value={percent} size={104} stroke={9} tone="blue">
                    <span className="ring__value tabular">{percent}%</span>
                    <span className="ring__label">complete</span>
                  </Ring>
                  <p className="card__title">{percent >= 80 ? 'Wrapping up' : percent >= 50 ? 'On track' : 'Early delivery'}</p>
                  <p className="card__desc">
                    {stats.completed} of {stats.total} tasks complete · {stats.inReview + stats.inProgress} in flight
                  </p>
                  <div className="ring-legend">
                    {Object.entries({
                      'To do': stats.todo,
                      'In progress': stats.inProgress,
                      'In review': stats.inReview,
                      Completed: stats.completed,
                    }).map(([label, value]) => (
                      <span className="ring-legend__item" key={label}>
                        <span className={`status-dot status-dot--${STATUS_TONE[label]}`} aria-hidden="true" />
                        {label} <b>{value}</b>
                      </span>
                    ))}
                  </div>
                </section>

                <section className="card">
                  <h2 className="card__title">Project facts</h2>
                  <ul className="fact-list">
                    <li><Users size={14} aria-hidden="true" /><span>Client</span><b>{project.client}</b></li>
                    <li><CalendarDays size={14} aria-hidden="true" /><span>Started</span><b>{project.startDate}</b></li>
                    <li><Clock size={14} aria-hidden="true" /><span>Target</span><b>{project.dueDate}</b></li>
                    <li>
                      <GithubIcon size={14} aria-hidden="true" />
                      <span>Repository</span>
                      <b className={project.repo.connected ? '' : 'muted'}>
                        {project.repo.connected ? project.repo.name : 'Not connected'}
                      </b>
                    </li>
                    {project.repo.connected ? (
                      <li><GitBranch size={14} aria-hidden="true" /><span>Branch</span><b className="mono">{project.repo.branch}</b></li>
                    ) : null}
                    <li>
                      <Share2 size={14} aria-hidden="true" />
                      <span>Client access</span>
                      <b>{share?.enabled && !share.revoked ? 'Link active' : 'Private'}</b>
                    </li>
                  </ul>
                  <p className="card__footnote">Repository connection is display-only. Sample activity only.</p>
                </section>

                {project.notes ? (
                  <section className="card card--note">
                    <h2 className="card__title">Internal note</h2>
                    <p className="card__desc">{project.notes}</p>
                    <DemoTag>Not visible to client</DemoTag>
                  </section>
                ) : null}

                <section className="card card--accent">
                  <span className="assist-preview__badge"><Sparkles size={12} aria-hidden="true" /> Assistant</span>
                  <h2 className="card__title">Summarise for the client</h2>
                  <p className="card__desc">Turn this project’s updates and tasks into a plain-language summary.</p>
                  <Button variant="primary" onClick={() => navigate(`/projects/${project.id}/assistant`)}>
                    Open project assistant <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                </section>

                <section className="card">
                  <h2 className="card__title">Danger zone</h2>
                  <p className="card__desc">Permanently delete this project along with all its milestones, tasks, updates, and chat messages.</p>
                  <Button variant="ghost-danger" icon={Trash2} onClick={() => setConfirmDeleteProject(true)}>
                    Delete project
                  </Button>
                </section>
              </aside>
            </div>
          ) : null}

          {activeTab === 'updates' ? (
            <div className="stack">
              <div className="section-bar">
                <p className="muted">{projectUpdates.length} updates · {projectUpdates.filter((u) => u.status === 'published').length} published</p>
                <Button variant="primary" size="sm" icon={FileText} onClick={() => navigate(`/updates/new?project=${project.id}`)}>New update</Button>
              </div>
              {projectUpdates.length === 0 ? (
                <EmptyState icon={FileText} title="No updates yet" description="Published updates appear in the client view and the assistant context." />
              ) : (
                <div className="updates-list">
                  {projectUpdates.map((update) => (
                    <UpdateCard
                      key={update.id}
                      update={update}
                      project={project}
                      onOpen={(item) => navigate(`/updates/${item.id}/edit`)}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === 'chat' ? (
            <div className="card card--flush client-assistant project-chat-full">
              <ProjectChat project={project} role="developer" />
            </div>
          ) : null}

          {activeTab === 'github' ? <GithubActivity projectId={project.id} embedded /> : null}

          {activeTab === 'assistant' ? (
            <div className="assistant-layout assistant-layout--project">
              <div className="card card--flush assistant-card">
                <AssistantChat projectId={project.id} />
              </div>
              <aside className="assistant-side">
                <section className="card">
                  <h2 className="card__title">Scoped to this project</h2>
                  <p className="card__desc">
                    Answers only draw on {project.name}. Switch projects from the top bar or the assistant page to change context.
                  </p>
                  <ul className="fact-list">
                    <li><ListChecks size={14} aria-hidden="true" /><span>Tasks</span><b>{stats.total}</b></li>
                    <li><FileText size={14} aria-hidden="true" /><span>Updates</span><b>{projectUpdates.length}</b></li>
                    <li><GithubIcon size={14} aria-hidden="true" /><span>Repo activity</span><b>Sample</b></li>
                  </ul>
                </section>
                <section className="card card--accent">
                  <h2 className="card__title">Mock responses only</h2>
                  <p className="card__desc">
                    This assistant is a UI demo. Replies come from a fixed set of fixtures and cite sample sources. No API key or model is used.
                  </p>
                </section>
              </aside>
            </div>
          ) : null}

          {activeTab === 'sharing' ? <SharePanel projectId={project.id} /> : null}
        </motion.div>
      </AnimatePresence>

      <TaskDialog
        open={taskOpen}
        onClose={() => {
          setTaskOpen(false)
          setMilestoneForTask('')
        }}
        task={editing}
        defaultProjectId={project.id}
        defaultMilestoneId={milestoneForTask}
      />

      <ConfirmModal
        open={Boolean(milestoneToRemove)}
        onClose={() => setMilestoneToRemove(null)}
        onConfirm={() => {
          if (milestoneToRemove) removeMilestone(project.id, milestoneToRemove.id)
          setMilestoneToRemove(null)
        }}
        title="Remove milestone?"
        description={
          milestoneToRemove
            ? `Remove "${milestoneToRemove.label}" from ${project.name}? Any tasks under it will stay in the project without a milestone.`
            : ''
        }
        confirmLabel="Remove milestone"
      />

      <ConfirmModal
        open={confirmDeleteProject}
        onClose={() => { if (!deletingProject) setConfirmDeleteProject(false) }}
        onConfirm={async () => {
          if (deletingProject) return
          setDeletingProject(true)
          const ok = await deleteProject(project.id)
          setDeletingProject(false)
          if (ok) {
            setConfirmDeleteProject(false)
            navigate('/projects')
          }
        }}
        title={`Delete "${project.name}"?`}
        description="This permanently deletes the project and all of its milestones, tasks, updates, and client messages. This cannot be undone."
        confirmLabel={deletingProject ? 'Deleting…' : 'Delete project'}
        confirmIcon={Trash2}
      />
    </div>
  )
}


import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  Clock3,
  Code2,
  FileText,
  Flame,
  FolderClosed,
  GitPullRequestArrow,
  Layers,
  Play,
  Plus,
  Zap,
} from 'lucide-react'
import gsap from 'gsap'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import {
  assignee,
  formatDate,
  formatDue,
  greeting,
  isOverdue,
  openTasks,
  PRIORITY_TONE,
  projectProgress,
  relativeDays,
  sortByDue,
  STATUS_TONE,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { Avatar, Badge, Button, Select } from '../components/ui'
import { TaskDialog } from '../components/TaskParts'
import { AnalysisPanel } from '../components/Analysis'
import { GithubIcon } from '../components/GithubIcon.jsx'

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 }
const STATUS_RANK = { 'In progress': 0, 'In review': 1, 'To do': 2 }

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function taskScore(task) {
  let score = 0
  if (isOverdue(task.due, task.status)) score -= 100
  score += (PRIORITY_RANK[task.priority] ?? 2) * 10
  score += (STATUS_RANK[task.status] ?? 2)
  return score
}

function pickCurrentTask(tasks) {
  const open = openTasks(tasks).filter((task) => task.status === 'In progress')
  const source = open.length ? open : openTasks(tasks)
  if (!source.length) return null
  return [...source].sort((a, b) => taskScore(a) - taskScore(b) || String(a.due).localeCompare(String(b.due)))[0]
}

function segments(done, total, width = 12) {
  const safeTotal = Math.max(total, 1)
  return Array.from({ length: width }, (_, i) => (i + 0.5) * (safeTotal / width) <= done)
}

const WEEK_DAYS = ['M', 'T', 'W', 'Th', 'F', 'S', 'Su']
const STREAK_KEY = 'tusk-streak-days'

function toLocalIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function streakKey(userKey) {
  return `${STREAK_KEY}:${userKey}`
}

function readWeekStreak(userKey) {
  const now = new Date()
  const todayIso = toLocalIso(now)
  let saved = []
  if (userKey) {
    try {
      const raw = JSON.parse(localStorage.getItem(streakKey(userKey)) || '[]')
      if (Array.isArray(raw)) saved = raw
    } catch { /* ignore */ }
  }
  const set = new Set(saved)
  set.add(todayIso)

  const dow = (now.getDay() + 6) % 7 // Mon = 0 .. Sun = 6
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow)
  const days = WEEK_DAYS.map((label, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const iso = toLocalIso(d)
    return { label, iso, active: set.has(iso), isToday: i === dow }
  })

  let count = 0
  for (let i = 0; i < 60; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    if (set.has(toLocalIso(d))) count += 1
    else break
  }
  return { days, count, list: [...set].slice(-60) }
}

export function Overview() {
  const { projects, tasks, updates, profile, session, updateTask, toggleMilestone, hasPaidPlan, toast } = useApp()
  const { navigate } = useRouter()
  const [taskOpen, setTaskOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [taskProjectId, setTaskProjectId] = useState(null)
  const [taskMilestoneId, setTaskMilestoneId] = useState('')
  const streakUser = String(session?.id || session?.email || profile?.email || '').trim().toLowerCase()
  const highlightKey = `tusk-highlight-project:${streakUser || 'guest'}`
  const [highlightProjectId, setHighlightProjectId] = useState(() => {
    try {
      return localStorage.getItem(highlightKey) || 'auto'
    } catch {
      return 'auto'
    }
  })
  const streak = useMemo(() => readWeekStreak(streakUser), [streakUser])
  const rootRef = useRef(null)

  const selectHighlightProject = (id) => {
    setHighlightProjectId(id)
    try {
      localStorage.setItem(highlightKey, id)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!streakUser) return
    try {
      localStorage.setItem(streakKey(streakUser), JSON.stringify(streak.list))
    } catch { /* ignore */ }
  }, [streakUser, streak.list])

  const pinnedProject =
    highlightProjectId !== 'auto' ? projects.find((p) => p.id === highlightProjectId) ?? null : null
  const scopedTasks = pinnedProject ? tasksForProject(tasks, pinnedProject.id) : tasks
  const currentTask = pickCurrentTask(scopedTasks)
  const currentProject =
    pinnedProject ?? (currentTask ? projects.find((p) => p.id === currentTask.projectId) ?? null : null)
  const focusProject =
    pinnedProject ?? currentProject ?? projects.find((p) => p.status !== 'Completed') ?? projects[0] ?? null

  const activeProjects = projects.filter((p) => p.status !== 'Completed')
  const open = openTasks(tasks)
  const scopedOpen = openTasks(scopedTasks)
  const overdueTasks = tasks.filter((t) => isOverdue(t.due, t.status))
  const inProgress = tasks.filter((t) => t.status === 'In progress')
  const completed = tasks.filter((t) => t.status === 'Completed')
  const stripTasks = sortByDue(scopedOpen).slice(0, 7)

  const focusStats = focusProject ? taskStats(tasksForProject(tasks, focusProject.id)) : null
  const focusPercent = focusProject ? projectProgress(tasks, focusProject) : 0
  const focusOpen = focusProject ? openTasks(tasksForProject(tasks, focusProject.id)) : []
  const focusNext = sortByDue(focusOpen)[0] ?? null

  const currentOverdue = currentTask ? isOverdue(currentTask.due, currentTask.status) : false
  const currentIndex = currentProject
    ? tasksForProject(tasks, currentProject.id).filter((t) => t.status !== 'Completed').findIndex((t) => t.id === currentTask?.id) + 1
    : 0
  const currentTotal = focusProject ? focusStats.total : 0

  const publishedCount = updates.filter((u) => u.status === 'published').length
  const recentUpdate = [...updates].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const ctx = gsap.context(() => {
      gsap.from('.js-reveal', {
        y: 18,
        opacity: 0,
        duration: 0.55,
        stagger: 0.055,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      })
    }, rootRef)
    return () => ctx.revert()
  }, [])

  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const firstName = profile?.name?.trim().split(/\s+/)[0]
  const person = profile ? assignee('me', profile) : null
  const hasProjects = projects.length > 0

  const openDialogFor = (task) => {
    if (task) {
      navigate(task.projectId ? `/projects/${task.projectId}/tasks/${task.id}` : `/tasks/${task.id}`)
      return
    }
    setEditingTask(null)
    setTaskOpen(true)
  }
  const closeDialog = () => {
    setTaskOpen(false)
    setEditingTask(null)
  }
  const advanceTask = () => {
    if (!currentTask) return
    const next = currentTask.status === 'To do' ? 'In progress' : currentTask.status === 'In progress' ? 'In review' : 'Completed'
    updateTask(currentTask.id, { status: next })
  }

  return (
    <div className="page page--home" ref={rootRef}>
      <header className="page-head page-head--home">
        <div className="page-head__text">
          <p className="eyebrow">{today}</p>
          <h1 className="page-title">{greeting()}{firstName ? `, ${firstName}!` : '!'}</h1>
        </div>
        {hasProjects ? (
          <div className="page-head__actions">
            <Select
              id="overview-highlight-project"
              aria-label="Highlight project"
              value={pinnedProject ? pinnedProject.id : 'auto'}
              onChange={(val) => selectHighlightProject(val)}
              options={[
                { value: 'auto', label: 'Highlight: Auto · Next up' },
                ...projects.map((proj) => ({
                  value: proj.id,
                  label: `Project: ${proj.name}${proj.client ? ` (${proj.client})` : ''}`,
                })),
              ]}
            />
            <Button variant="secondary" icon={FileText} onClick={() => navigate('/updates/new')}>Write update</Button>
            <Button variant="primary" icon={Plus} onClick={() => openDialogFor(null)}>New task</Button>
          </div>
        ) : null}
      </header>

      {/* Hero row: big current-task card + streak card | continue-project card */}
      <div className="home-hero js-reveal">
        <div className="home-hero__left">
        {currentTask ? (
          <motion.section
            className={`hero-task ${currentOverdue ? 'hero-task--overdue' : ''}`}
            initial={{ opacity: 0.9 }}
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          >
            {currentOverdue ? (
              <CircleAlert className="hero-task__watermark" aria-hidden="true" />
            ) : (
              <Zap className="hero-task__watermark" aria-hidden="true" />
            )}
            <div className="hero-task__top">
              {currentOverdue ? (
                <span className="hero-task__alert-pill">
                  <span className="hero-task__alert-dot" aria-hidden="true" />
                  Overdue · {formatDue(currentTask.due)}
                </span>
              ) : null}
              {currentProject ? (
                <button
                  type="button"
                  className="hero-task__project-pill"
                  onClick={() => navigate(`/projects/${currentProject.id}`)}
                  title={`Open project: ${currentProject.name}${currentProject.client ? ` (${currentProject.client})` : ''}`}
                >
                  <FolderClosed size={12} aria-hidden="true" />
                  <span>{currentProject.name}{currentProject.client ? ` · ${currentProject.client}` : ''}</span>
                </button>
              ) : null}
              <p className="hero-task__meta">
                {currentTask.status}
                {!currentOverdue && currentTask.due ? ` · Due ${formatDue(currentTask.due)}` : ''}
              </p>
            </div>
            <h2 className="hero-task__title" title={currentTask.title}>{currentTask.title}</h2>
            <p className="hero-task__desc" title={currentTask.description || ''}>
              {currentTask.description || 'No description yet. Open the task to add detail before you start.'}
            </p>
            <div className="hero-task__tags">
              <span className="hero-task__tag">{currentTask.priority} priority</span>
              {currentTask.labels?.slice(0, 2).map((label) => (
                <span className="hero-task__tag" key={label}>{label}</span>
              ))}
              {currentTask.github?.ref ? <span className="hero-task__tag hero-task__tag--mono">{currentTask.github.ref}</span> : null}
              <span className="hero-task__tag">{plural(open.length, 'open task')}</span>
            </div>
            <div className="hero-task__foot">
              <span className="hero-task__avatars" aria-hidden="true">
                <Avatar person={person} size={24} />
              </span>
              <span className="hero-task__foot-text">
                {currentOverdue ? <Clock3 size={14} aria-hidden="true" /> : null}
                {relativeDays(currentTask.due) ?? 'No due date'} · {currentProject?.name ?? ''}
              </span>
              <div className="hero-task__actions">
                <button
                  type="button"
                  className="hero-task__start"
                  onClick={advanceTask}
                >
                  {currentTask.status === 'To do' ? 'Start task' : currentTask.status === 'In progress' ? 'Move to review' : 'Mark done'}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
                <button type="button" className="hero-task__open" onClick={() => openDialogFor(currentTask)}>
                  Open task
                </button>
              </div>
            </div>
          </motion.section>
        ) : (
          <section className="hero-task hero-task--empty">
            <Zap className="hero-task__watermark" aria-hidden="true" />
            <div className="hero-task__top">
              {pinnedProject ? (
                <button
                  type="button"
                  className="hero-task__project-pill"
                  onClick={() => navigate(`/projects/${pinnedProject.id}`)}
                >
                  <FolderClosed size={12} aria-hidden="true" />
                  <span>{pinnedProject.name}{pinnedProject.client ? ` · ${pinnedProject.client}` : ''}</span>
                </button>
              ) : null}
              <p className="hero-task__meta">{hasProjects ? 'Current task' : 'Get started'}</p>
            </div>
            <h2 className="hero-task__title">
              {pinnedProject ? `No open tasks in ${pinnedProject.name}` : hasProjects ? 'No open tasks yet' : 'Create your first project'}
            </h2>
            <p className="hero-task__desc">
              {hasProjects
                ? 'Add a task and it will show here as your current task to work on next.'
                : 'Tasks, updates and sharing need a project. Create one, then add your first task.'}
            </p>
            {!hasProjects ? (
              <div className="hero-task__steps" aria-hidden="true">
                <span className="hero-task__step">1. Create a project</span>
                <span className="hero-task__step">2. Add a task</span>
                <span className="hero-task__step">3. Share progress</span>
              </div>
            ) : null}
            <div className="hero-task__foot">
              <div className="hero-task__actions">
                {hasProjects ? (
                  <button type="button" className="hero-task__start" onClick={() => openDialogFor(null)}>
                    <Plus size={15} aria-hidden="true" /> New task
                  </button>
                ) : (
                  <button type="button" className="hero-task__start" onClick={() => navigate('/projects')} data-tour="create-project">
                    Create project <ArrowRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

          <section className="streak-card" aria-label="Weekly streak">
            <div className="streak-card__info">
              <span className="streak-card__badge" aria-hidden="true">
                <Flame size={18} />
              </span>
              <div>
                <p className="streak-card__title">
                  {streak.count} {streak.count === 1 ? 'day' : 'days'} streak
                </p>
                <p className="streak-card__sub">Show up each day to keep your flame alive.</p>
              </div>
            </div>
            <div className="streak-card__days" role="list" aria-label="This week">
              {streak.days.map((day) => (
                <div
                  key={day.iso}
                  role="listitem"
                  className={`streak-day ${day.active ? 'is-active' : ''} ${day.isToday ? 'is-today' : ''}`}
                  aria-label={`${day.label}${day.active ? ', completed' : ''}`}
                >
                  <span className="streak-day__dot" aria-hidden="true">
                    {day.active ? <Flame size={13} /> : null}
                  </span>
                  <span className="streak-day__label">{day.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="continue-card js-reveal" aria-label="Continue project">
          <div className="continue-card__head">
            <span className="continue-card__label"><Code2 size={14} aria-hidden="true" /> Continue project</span>
            <FolderClosed size={16} aria-hidden="true" className="continue-card__icon" />
          </div>
          {focusProject ? (
            <>
              <h2 className="continue-card__title">{focusProject.name}</h2>
              <div className="continue-card__segments" aria-hidden="true">
                {segments(focusStats.completed, focusStats.total).map((done, i) => (
                  <span key={i} className={`continue-card__seg ${done ? 'is-done' : ''}`} />
                ))}
              </div>
              <p className="continue-card__meta">
                {focusStats.total
                  ? `${focusStats.completed} of ${focusStats.total} tasks done · ${focusPercent}% complete`
                  : 'No tasks yet in this project'}
                {' · '}{focusProject.client}
              </p>
              <div className="continue-card__next">
                <p className="continue-card__next-label">Next up</p>
                <p className="continue-card__next-title" title={focusNext?.title ?? ''}>
                  {focusNext ? focusNext.title : 'Add the first task'}
                </p>
                <p className="continue-card__next-meta">
                  {focusNext
                    ? `${focusNext.status} · ${focusNext.priority} · Due ${formatDue(focusNext.due)}`
                    : 'Create a task to start work.'}
                </p>
              </div>
              <div className="continue-card__actions">
                {focusNext ? (
                  <>
                    <Button variant="primary" className="continue-card__btn" onClick={() => openDialogFor(focusNext)}>
                      <Play size={14} aria-hidden="true" /> Open next task
                    </Button>
                    <Button variant="ghost" onClick={() => navigate(`/projects/${focusProject.id}`)}>
                      Open project <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="primary" className="continue-card__btn" onClick={() => openDialogFor(null)}>
                      <Plus size={14} aria-hidden="true" /> Add task
                    </Button>
                    <Button variant="ghost" onClick={() => navigate(`/projects/${focusProject.id}`)}>
                      Open project <ArrowRight size={14} aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <h2 className="continue-card__title">No project yet</h2>
              <p className="continue-card__meta">Create a project to track progress here.</p>
              <div className="continue-card__next">
                <p className="continue-card__next-label">Next up</p>
                <p className="continue-card__next-title">Create your first project</p>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Current tasks list */}
      <section className="home-section js-reveal" aria-label="Current tasks">
        <div className="home-section__head">
          <div>
            <h2 className="home-section__title">Current tasks{pinnedProject ? ` · ${pinnedProject.name}` : ''}</h2>
            <p className="home-section__desc">Open work, in due-date order. Click a row to open the task.</p>
          </div>
          <button type="button" className="link-btn" onClick={() => navigate('/tasks')}>
            View all tasks <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </div>
        {stripTasks.length === 0 ? (
          <div className="task-strip task-strip--empty">
            <p className="muted">
              {hasProjects ? 'No open tasks. Create a task and it will appear here.' : 'No tasks yet. Create a project first, then add a task.'}
            </p>
            {hasProjects ? (
              <Button variant="primary" size="sm" icon={Plus} onClick={() => openDialogFor(null)}>New task</Button>
            ) : null}
          </div>
        ) : (
          <div className="card" style={{ padding: '6px 10px' }}>
            <ul className="mini-tasks" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {stripTasks.map((task) => {
                const project = projects.find((p) => p.id === task.projectId)
                const milestone = project?.milestones?.find((m) => m.id === task.milestoneId)
                const overdue = isOverdue(task.due, task.status)
                const isCurrent = currentTask?.id === task.id
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="mini-task"
                      style={{
                        padding: '11px 10px',
                        gap: 12,
                        ...(isCurrent ? { background: 'var(--green-soft, rgba(22, 163, 74, 0.08))' } : {}),
                      }}
                      onClick={() => openDialogFor(task)}
                    >
                      <span
                        className={`mini-task__status mini-task__status--${overdue ? 'red' : STATUS_TONE[task.status]}`}
                        aria-hidden="true"
                      />
                      <span className="mini-task__body">
                        <span className="mini-task__title" title={task.title}>{task.title}</span>
                        <span className="mini-task__meta">
                          {[project?.name ?? 'No project', milestone?.label ?? null, task.status].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {isCurrent ? <Badge tone="green" dot>Current</Badge> : null}
                        <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
                        <span className={`mini-task__due ${overdue ? 'is-overdue' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CalendarDays size={12} aria-hidden="true" />
                          {overdue ? `Overdue · ${formatDue(task.due)}` : formatDue(task.due)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Built-in Live Workspace Analysis */}
      <section className="card home-analysis js-reveal" aria-label="Workspace analysis">
        <div className="home-analysis__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="analysis-drawer__icon" aria-hidden="true">
              <Activity size={16} />
            </span>
            <div>
              <h2 className="home-section__title" style={{ margin: 0 }}>Live Workspace Analysis</h2>
              <p className="card__desc" style={{ margin: '2px 0 0' }}>
                Built-in real-time summary of project freshness, overdue work, and active workspace context.
              </p>
            </div>
          </div>
        </div>
        <AnalysisPanel navigate={navigate} embedded />
      </section>

      {/* Bottom detail rows (3 consistent overview cards) */}
      <div className="home-details js-reveal">
        <section className="card home-detail">
          <div className="home-detail__head">
            <h3 className="home-detail__title">Projects needing attention</h3>
            <Badge tone={overdueTasks.length > 0 ? 'red' : 'green'}>
              {overdueTasks.length > 0 ? `${overdueTasks.length} overdue` : 'On track'}
            </Badge>
          </div>
          <p className="home-detail__desc">Overdue work surfaces here first.</p>
          <div className="home-detail__body">
            {overdueTasks.length === 0 ? (
              <p className="muted">Nothing overdue. All open tasks are on track.</p>
            ) : (
              <ul className="home-attention">
                {overdueTasks.slice(0, 3).map((task) => {
                  const project = projects.find((p) => p.id === task.projectId)
                  return (
                    <li key={task.id}>
                      <button type="button" className="home-attention__item" onClick={() => openDialogFor(task)}>
                        <CircleAlert size={15} aria-hidden="true" className="home-attention__icon" />
                        <span>
                          <span className="home-attention__title">{task.title}</span>
                          <span className="home-attention__meta">{project?.name} · Overdue {formatDue(task.due)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className="home-detail__foot">
            <button type="button" className="link-btn" onClick={() => navigate('/projects')}>All projects</button>
            {overdueTasks.length > 0 ? (
              <button type="button" className="link-btn" onClick={() => navigate('/tasks?view=list')}>Review overdue</button>
            ) : null}
          </div>
        </section>

        <section className="card home-detail">
          <div className="home-detail__head">
            <h3 className="home-detail__title">Recent update</h3>
            <Badge tone={recentUpdate ? (recentUpdate.status === 'published' ? 'green' : 'orange') : 'gray'}>
              {recentUpdate ? (recentUpdate.status === 'published' ? 'Published' : 'Draft') : 'None'}
            </Badge>
          </div>
          <p className="home-detail__desc">The last note you wrote or published.</p>
          <div className="home-detail__body">
            {recentUpdate ? (
              <button type="button" className="home-update" onClick={() => navigate(`/updates/${recentUpdate.id}/edit`)}>
                <span className="home-update__title">{recentUpdate.title}</span>
                <span className="home-update__meta">
                  {projects.find((p) => p.id === recentUpdate.projectId)?.name ?? 'Project'} · {formatDate(recentUpdate.updatedAt, { withYear: true })}
                </span>
                <span className="home-update__summary">{recentUpdate.summary || 'No summary yet.'}</span>
              </button>
            ) : (
              <p className="muted">No updates yet. Write a progress note to keep your client in the loop.</p>
            )}
          </div>
          <div className="home-detail__foot">
            <button type="button" className="link-btn" onClick={() => navigate(hasProjects ? '/updates/new' : '/projects')}>
              {hasProjects ? 'Write an update' : 'Create a project first'}
            </button>
            {updates.length > 0 ? (
              <button type="button" className="link-btn" onClick={() => navigate('/updates')}>All updates</button>
            ) : null}
          </div>
        </section>

        <section className="card home-detail">
          {(() => {
            const linkedRepos = projects.filter((p) => p.repo?.connected && p.repo?.name)
            return (
              <>
                <div className="home-detail__head">
                  <h3 className="home-detail__title">GitHub &amp; Autopilot</h3>
                  <Badge tone={linkedRepos.length > 0 ? 'blue' : 'gray'}>
                    {linkedRepos.length > 0 ? `${linkedRepos.length} linked` : 'Not linked'}
                  </Badge>
                </div>
                <p className="home-detail__desc">Connected repositories synced with Tusk.</p>
                <div className="home-detail__body">
                  {linkedRepos.length === 0 ? (
                    <p className="muted">No repositories linked yet. Connect a GitHub repo on a project to enable commits &amp; Autopilot.</p>
                  ) : (
                    <ul className="home-attention">
                      {linkedRepos.slice(0, 3).map((proj) => (
                        <li key={proj.id}>
                          <button type="button" className="home-attention__item" onClick={() => navigate(`/projects/${proj.id}/autopilot`)}>
                            <GithubIcon size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: 'var(--blue)' }} />
                            <span>
                              <span className="home-attention__title">{proj.name}</span>
                              <span className="home-attention__meta mono">{proj.repo.name}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="home-detail__foot">
                  <button type="button" className="link-btn" onClick={() => navigate('/github')}>
                    <GithubIcon size={13} aria-hidden="true" /> GitHub activity
                  </button>
                  <button type="button" className="link-btn" onClick={() => navigate('/automations')}>
                    Automations
                  </button>
                </div>
              </>
            )
          })()}
        </section>
      </div>

      {/* Progress numbers (like “Your progress”) */}
      <section className="home-progress js-reveal" aria-label="Your progress">
        <div className="home-progress__head">
          <h2 className="home-section__title">Your progress</h2>
        </div>
        <div className="home-progress__grid">
          <div className="home-progress__item">
            <p className="home-progress__label">Open tasks</p>
            <p className="home-progress__value tabular">{open.length}</p>
            <p className="home-progress__note">{plural(inProgress.length, 'task')} in progress</p>
          </div>
          <div className="home-progress__item">
            <p className="home-progress__label">Completed</p>
            <p className="home-progress__value tabular">{completed.length}</p>
            <p className="home-progress__note">{tasks.length ? plural(tasks.length - completed.length, 'task') + ' left' : 'No tasks yet'}</p>
          </div>
          <div className="home-progress__item">
            <p className="home-progress__label">Projects</p>
            <p className="home-progress__value tabular">{activeProjects.length}</p>
            <p className="home-progress__note">{plural(projects.length, 'project')} total</p>
          </div>
          <div className="home-progress__item">
            <p className="home-progress__label">Overdue</p>
            <p className="home-progress__value tabular">{overdueTasks.length}</p>
            <p className="home-progress__note">{publishedCount} update{publishedCount === 1 ? '' : 's'} published</p>
          </div>
        </div>
        <p className="home-progress__foot">
          <Clock3 size={13} aria-hidden="true" />
          {currentTask && currentIndex > 0
            ? `Current task is step ${currentIndex} of ${currentTotal} open tasks in ${currentProject?.name ?? 'its project'}.`
            : 'Open a task to see it here as your current task.'}
          <GitPullRequestArrow size={13} aria-hidden="true" className="home-progress__foot-icon" />
          <Layers size={13} aria-hidden="true" />
        </p>
      </section>

      <TaskDialog
        open={taskOpen}
        onClose={() => {
          closeDialog()
          setTaskProjectId(null)
          setTaskMilestoneId('')
        }}
        task={editingTask}
        defaultProjectId={taskProjectId ?? focusProject?.id}
        defaultMilestoneId={taskMilestoneId}
      />
    </div>
  )
}

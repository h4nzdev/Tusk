import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  FileText,
  FolderClosed,
  GitCommitHorizontal,
  Plus,
  Timer,
} from 'lucide-react'
import gsap from 'gsap'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import {
  assignee,
  dueState,
  formatDate,
  greeting,
  isOverdue,
  openTasks,
  projectProgress,
  sortByDue,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { Avatar, Badge, Button, DemoTag, EmptyState, Progress, SectionHeader } from '../components/ui'
import { TaskDialog } from '../components/TaskParts'

function StatCard({ icon: Icon, label, value, suffix, note, tone, to, onNavigate }) {
  return (
    <button type="button" className={`stat js-reveal stat--${tone}`} onClick={() => onNavigate(to)}>
      <span className="stat__top">
        <span className="stat__icon"><Icon size={17} strokeWidth={1.9} aria-hidden="true" /></span>
        <ArrowUpRight size={15} className="stat__arrow" aria-hidden="true" />
      </span>
      <span className="stat__value tabular">
        <span className="js-count" data-value={value}>{value}</span>
        {suffix ? <span className="stat__suffix">{suffix}</span> : null}
      </span>
      <span className="stat__label">{label}</span>
      <span className="stat__note">{note}</span>
    </button>
  )
}

export function Overview() {
  const { projects, tasks, updates, profile } = useApp()
  const { navigate } = useRouter()
  const [taskOpen, setTaskOpen] = useState(false)
  const rootRef = useRef(null)

  const activeProjects = projects.filter((project) => project.status !== 'Completed')
  const open = openTasks(tasks)
  const overdue = tasks.filter((task) => isOverdue(task.due, task.status))
  const completed = tasks.filter((task) => task.status === 'Completed')
  const inProgress = tasks.filter((task) => task.status === 'In progress')
  const recentUpdates = [...updates]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 3)
  const commits = []
  const upcoming = sortByDue(open).slice(0, 5)

  const attention = projects
    .map((project) => {
      const projectTasks = tasksForProject(tasks, project.id)
      const projectOverdue = projectTasks.filter((task) => isOverdue(task.due, task.status))
      const unhealthy = project.health === 'blocked' || project.health === 'at-risk'
      return { project, projectOverdue, unhealthy }
    })
    .filter((item) => item.unhealthy || item.projectOverdue.length > 0)
    .sort((a, b) => b.projectOverdue.length - a.projectOverdue.length)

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
      gsap.utils.toArray('.js-count').forEach((el) => {
        const target = Number(el.dataset.value)
        const counter = { value: 0 }
        gsap.to(counter, {
          value: target,
          duration: 1,
          ease: 'power2.out',
          delay: 0.15,
          onUpdate: () => {
            el.textContent = String(Math.round(counter.value))
          },
        })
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

  return (
    <div className="page" ref={rootRef}>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">{today} · All times local</p>
          <h1 className="page-title">{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
          <p className="page-head__desc">
            {activeProjects.length} active client projects. {overdue.length} task{overdue.length === 1 ? '' : 's'} {overdue.length === 1 ? 'needs' : 'need'} attention and {recentUpdates.length} updates were touched recently.
          </p>
        </div>
        <div className="page-head__actions">
            {hasProjects ? (<><Button variant="secondary" icon={FileText} onClick={() => navigate('/updates/new')}>Write update</Button><Button variant="primary" icon={Plus} onClick={() => setTaskOpen(true)}>New task</Button></>) : (<Button variant="primary" icon={Plus} onClick={() => navigate('/projects')}>Create project</Button>)}
        </div>
      </header>

      <section className="stat-grid" aria-label="Workspace summary">
        <StatCard
          icon={FolderClosed}
          label="Active projects"
          value={activeProjects.length}
          note={`${projects.length} total in workspace`}
          tone="blue"
          to="/projects"
          onNavigate={navigate}
        />
        <StatCard
          icon={Timer}
          label="Tasks in progress"
          value={inProgress.length}
          note={`${open.length} open across all projects`}
          tone="purple"
          to="/tasks?status=In+progress"
          onNavigate={navigate}
        />
        <StatCard
          icon={CheckCircle2}
          label="Tasks completed"
          value={completed.length}
          note="This delivery cycle"
          tone="green"
          to="/tasks?status=Completed"
          onNavigate={navigate}
        />
        <StatCard
          icon={CircleAlert}
          label="Need attention"
          value={overdue.length}
          suffix=" overdue"
          note={attention.length ? `${attention.length} projects affected` : 'Nothing overdue'}
          tone="orange"
          to="/tasks?status=overdue"
          onNavigate={navigate}
        />
      </section>

      <div className="overview-grid">
        <div className="overview-col">
          <section className="card js-reveal">
            <SectionHeader
              title="Projects needing attention"
              description="Overdue work or delivery risk"
              action={<button type="button" className="link-btn" onClick={() => navigate('/projects')}>All projects</button>}
            />
            {attention.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Everything is on track" description="No overdue tasks or blocked projects." compact />
            ) : (
              <ul className="attention-list">
                {attention.map(({ project, projectOverdue, unhealthy }) => (
                  <li key={project.id}>
                    <button type="button" className="attention" onClick={() => navigate(`/projects/${project.id}`)}>
                      <span className={`attention__accent attention__accent--${project.accent}`} aria-hidden="true" />
                      <span className="attention__body">
                        <span className="attention__name">{project.name}</span>
                        <span className="attention__meta">
                          {unhealthy ? (project.health === 'blocked' ? 'Paused by client' : 'Security review') : 'Delivery risk'}
                          {projectOverdue.length ? ` · ${projectOverdue.length} overdue` : ''}
                        </span>
                      </span>
                      <Badge tone={projectOverdue.length ? 'red' : 'orange'}>
                        {projectOverdue.length ? 'Overdue' : 'At risk'}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card js-reveal">
            <SectionHeader
              title="Upcoming & overdue"
              description="Next deadlines across open tasks"
              action={<button type="button" className="link-btn" onClick={() => navigate('/tasks')}>Open tasks</button>}
            />
            {projects.length === 0 ? (
              <EmptyState icon={FolderClosed} title="Create your first project" description="Tasks, updates and sharing need a project. Start by creating one." compact action={<Button variant="primary" onClick={() => navigate('/projects')}>Create project</Button>} />
            ) : upcoming.length === 0 ? (
              <EmptyState title="No open tasks" description="Create a task to get started." compact />
            ) : (
              <ul className="mini-tasks">
                {upcoming.map((task) => {
                  const project = projects.find((item) => item.id === task.projectId)
                  const due = dueState(task)
                  return (
                    <li key={task.id}>
                      <button type="button" className="mini-task" onClick={() => navigate('/tasks')}>
                        <span className={`mini-task__status mini-task__status--${due.tone}`} aria-hidden="true" />
                        <span className="mini-task__body">
                          <span className="mini-task__title">{task.title}</span>
                          <span className="mini-task__meta">
                            {project?.client} · {task.status}
                          </span>
                        </span>
                        <span className={`mini-task__due ${due.tone === 'red' ? 'is-overdue' : ''}`}>{due.label}</span>
                        <Avatar person={person} size={22} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="card js-reveal">
            <SectionHeader
              title="Portfolio progress"
              description="Completed tasks per project"
              action={<DemoTag>Live mock state</DemoTag>}
            />
            {activeProjects.length===0 ? (<p className="muted">No active projects yet.</p>) : (<ul className="portfolio">
              {activeProjects.map((project) => {
                const stats = taskStats(tasksForProject(tasks, project.id))
                const percent = projectProgress(tasks, project)
                return (
                  <li key={project.id}>
                    <button type="button" className="portfolio__row" onClick={() => navigate(`/projects/${project.id}`)}>
                      <span className="portfolio__label">
                        <span className="portfolio__name">{project.name}</span>
                        <span className="portfolio__client">{stats.completed}/{stats.total} tasks · {project.client}</span>
                      </span>
                      <span className="portfolio__bar">
                        <Progress value={percent} tone={project.accent} label={`${project.name} progress`} size="sm" />
                      </span>
                      <span className="portfolio__percent tabular">{percent}%</span>
                    </button>
                  </li>
                )
              })}
            </ul>)}
          </section>
        </div>

        <div className="overview-col">
          <section className="card js-reveal">
            <SectionHeader
              title="Recent updates"
              description="Drafts and client-visible notes"
              action={<button type="button" className="link-btn" onClick={() => navigate('/updates')}>View all</button>}
            />
            {recentUpdates.length===0 ? (<p className="muted">No updates yet. Write an update to share progress.</p>) : (<ul className="update-mini">
              {recentUpdates.map((update) => {
                const project = projects.find((item) => item.id === update.projectId)
                return (
                  <li key={update.id}>
                    <button type="button" className="update-mini__item" onClick={() => navigate(`/updates/${update.id}/edit`)}>
                      <span className="update-mini__head">
                        <span className="update-mini__project">{project?.name}</span>
                        <Badge tone={update.status === 'published' ? 'green' : 'orange'}>
                          {update.status === 'published' ? 'Published' : 'Draft'}
                        </Badge>
                      </span>
                      <span className="update-mini__title">{update.title}</span>
                      <span className="update-mini__meta">
                        {update.author} · {formatDate(update.updatedAt, { withYear: true })}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>)}
          </section>

          <section className="card js-reveal">
            <SectionHeader
              title="Latest GitHub activity"
              description="Commits across connected repos"
              action={<button type="button" className="link-btn" onClick={() => navigate('/github')}>Open activity</button>}
            />
            {commits.length === 0 ? (
              <p className="muted">No repository commits yet. Connect a repo in a project to see activity. GitHub sync is mock-only.</p>
            ) : (
              <ul className="commit-mini">
                {commits.map((commit) => (
                  <li key={commit.meta} className="commit-mini__item">
                    <span className="commit-mini__icon"><GitCommitHorizontal size={14} aria-hidden="true" /></span>
                  <span className="commit-mini__body">
                    <span className="commit-mini__msg">{commit.message}</span>
                    <span className="commit-mini__meta">{commit.repo} · {commit.meta}</span>
                  </span>
                </li>
              ))}
              </ul>
            )}
            <p className="card__footnote">Sample repository data. No GitHub connection is active.</p>
          </section>

          <motion.section
            className="card card--accent js-reveal"
            initial={{ opacity: 0.9 }}
            whileHover={{ y: -2 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          >
            <span className="assist-preview__badge"><Sparkle /> AI project assistant</span>
            <h3 className="assist-preview__title">“What should I tell the client this week?”</h3>
            <p className="assist-preview__desc">
              Draft a plain-language summary from your updates, tasks and repo activity. Responses are mock, generated from this demo data.
            </p>
            <div className="assist-preview__actions">
              <Button variant="primary" onClick={() => navigate('/assistant')}>Open assistant</Button>
              <Button variant="ghost" onClick={() => navigate(hasProjects ? `/projects/${projects[0].id}/assistant` : '/projects')}>{hasProjects ? `Try on ${projects[0].name}` : 'Create a project'}</Button>
            </div>
          </motion.section>
        </div>
      </div>

      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} />
    </div>
  )
}

function Sparkle() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2z" />
    </svg>
  )
}

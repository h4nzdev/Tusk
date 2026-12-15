import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  FolderClosed,
  Plus,
  Search,
  Share2,
  Users,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { PROJECT_TONE, projectProgress, taskStats, tasksForProject } from '../lib/derive'
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  Progress,
  SectionHeader,
  Select,
} from '../components/ui'

const FILTERS = ['All', 'In progress', 'In review', 'Planning', 'Paused', 'Completed']
const SORTS = [
  { value: 'recent', label: 'Recent activity' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'progress', label: 'Progress' },
  { value: 'due', label: 'Due date' },
]

function ProjectCard({ project, tasks, onOpen, onShare }) {
  const stats = taskStats(tasksForProject(tasks, project.id))
  const percent = projectProgress(tasks, project)
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 280, damping: 30 }}
      className={`project-card project-card--${project.accent}`}
    >
      <div className="project-card__accent" aria-hidden="true" />
      <header className="project-card__head">
        <div className="project-card__title-wrap">
          <h3 className="project-card__title">{project.name}</h3>
          <p className="project-card__client">{project.client}</p>
        </div>
        <Badge tone={PROJECT_TONE[project.status]} dot>{project.status}</Badge>
      </header>
      <p className="project-card__desc">{project.description}</p>

      <div className="project-card__progress">
        <div className="project-card__progress-head">
          <span>{stats.completed} of {stats.total} tasks</span>
          <span className="tabular">{percent}%</span>
        </div>
        <Progress value={percent} tone={project.accent} size="sm" label={`${project.name} progress`} />
      </div>

      <div className="project-card__tags">
        <span className={`tag ${project.repo.connected ? '' : 'tag--muted'}`}>
          <GithubIcon size={12} aria-hidden="true" />
          {project.repo.connected ? project.repo.name : 'No repo connected'}
        </span>
        <span className={`tag ${project.shared ? 'tag--on' : 'tag--muted'}`}>
          <Users size={12} aria-hidden="true" />
          {project.shared ? 'Client shared' : 'Private'}
        </span>
      </div>

      <footer className="project-card__foot">
        <span className="project-card__activity">Updated {project.lastActivity}</span>
        <div className="project-card__actions">
          <button type="button" className="link-btn" onClick={() => onShare(project.id)}>
            <Share2 size={13} aria-hidden="true" /> Share
          </button>
          <Button size="sm" variant="secondary" onClick={() => onOpen(project.id)}>
            Open <ArrowRight size={13} aria-hidden="true" />
          </Button>
        </div>
      </footer>
    </motion.article>
  )
}

export function Projects() {
  const { projects, tasks, createProject } = useApp()
  const { navigate } = useRouter()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('recent')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', client: '', description: '', repo: '', dueDate: '' })
  const [error, setError] = useState('')

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    const list = projects.filter((project) => {
      const matchesTerm = !term || `${project.name} ${project.client} ${project.description}`.toLowerCase().includes(term)
      const matchesFilter = filter === 'All' || project.status === filter
      return matchesTerm && matchesFilter
    })
    const sorted = [...list]
    if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'progress') sorted.sort((a, b) => projectProgress(tasks, b) - projectProgress(tasks, a))
    if (sort === 'due') sorted.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    return sorted
  }, [projects, tasks, query, filter, sort])

  const open = (id) => navigate(`/projects/${id}`)

  const submitProject = (event) => {
    event.preventDefault()
    if (!form.name.trim() || !form.client.trim()) {
      setError('Project name and client are required.')
      return
    }
    const project = createProject(form)
    setModalOpen(false)
    setForm({ name: '', client: '', description: '', repo: '', dueDate: '' })
    setError('')
    navigate(`/projects/${project.id}`)
  }

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Workspace</p>
          <h1 className="page-title">Projects</h1>
          <p className="page-head__desc">
            Every client engagement, its repository state and what the client can see.
          </p>
        </div>
        <div className="page-head__actions">
          <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>New project</Button>
        </div>
      </header>

      <div className="toolbar">
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects or clients"
            aria-label="Search projects"
          />
          {query ? (
            <button type="button" className="search-field__clear" onClick={() => setQuery('')} aria-label="Clear search">
              ×
            </button>
          ) : null}
        </label>
        <div className="filter-chips" role="group" aria-label="Filter by status">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className={`chip ${filter === item ? 'is-active' : ''}`}
              onClick={() => setFilter(item)}
              aria-pressed={filter === item}
            >
              {item}
              {item !== 'All' ? (
                <span className="chip__count">{projects.filter((project) => project.status === item).length}</span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="toolbar__right">
          <span className="toolbar__label">Sort</span>
          <Select value={sort} onChange={setSort} options={SORTS} aria-label="Sort projects" />
        </div>
      </div>

      <p className="result-count">
        {filtered.length} of {projects.length} projects
        {query ? ` matching “${query}”` : ''}
      </p>

      <AnimatePresence mode="popLayout">
        {filtered.length === 0 ? (
          <EmptyState
            key="empty"
            icon={FolderClosed}
            title={projects.length===0 ? "No projects yet" : "No projects match those filters"}
            description={projects.length===0 ? "Create your first project to add tasks, updates and sharing." : "Try a different search term or clear the status filter."}
            action={projects.length===0 ? (<Button variant="primary" onClick={() => setModalOpen(true)}>Create project</Button>) : (<Button variant="secondary" onClick={() => { setQuery(''); setFilter('All') }}>Clear filters</Button>)}
          />
        ) : (
          <motion.div className="project-grid" layout key="grid">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                tasks={tasks}
                onOpen={open}
                onShare={(id) => navigate(`/projects/${id}/sharing`)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New project"
        description="Projects are stored in this browser session only."
        footer={
          <>
            <span className="modal__footer-spacer" />
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="project-form">Create project</Button>
          </>
        }
      >
        <form id="project-form" className="form" onSubmit={submitProject}>
          <Field label="Project name" htmlFor="project-name" required>
            <input
              id="project-name"
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Meridian Checkout Rebuild"
              autoFocus
            />
          </Field>
          <div className="form-grid">
            <Field label="Client" htmlFor="project-client" required>
              <input
                id="project-client"
                className="input"
                value={form.client}
                onChange={(event) => setForm({ ...form, client: event.target.value })}
                placeholder="Client or company"
              />
            </Field>
            <Field label="Target date" htmlFor="project-due">
              <input
                id="project-due"
                type="date"
                className="input"
                value={form.dueDate}
                onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Short description" htmlFor="project-desc">
            <textarea
              id="project-desc"
              className="input input--textarea"
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="What are you building and for whom?"
            />
          </Field>
          <Field label="Repository" htmlFor="project-repo" hint="Optional. Recorded as a demo repository name; nothing is connected.">
            <input
              id="project-repo"
              className="input"
              value={form.repo}
              onChange={(event) => setForm({ ...form, repo: event.target.value })}
              placeholder="owner/repo"
            />
          </Field>
          {error ? <p className="form__error" role="alert">{error}</p> : null}
        </form>
      </Modal>

      <section className="card card--flush">
        <SectionHeader title="How sharing works in this demo" description="Client links are local previews only." />
        <div className="info-grid">
          <div className="info">
            <span className="info__icon"><Share2 size={16} aria-hidden="true" /></span>
            <p className="info__title">Unique share links</p>
            <p className="info__text">Each project gets a clearly fake preview link with optional passcode and expiry.</p>
          </div>
          <div className="info">
            <span className="info__icon"><Users size={16} aria-hidden="true" /></span>
            <p className="info__title">Client-safe view</p>
            <p className="info__text">Clients see published updates, progress summaries and approved activity only.</p>
          </div>
          <div className="info">
            <span className="info__icon"><GithubIcon size={16} aria-hidden="true" /></span>
            <p className="info__title">No live integrations</p>
            <p className="info__text">Repository activity is sample data. GitHub access arrives with the backend.</p>
          </div>
        </div>
      </section>
    </div>
  )
}

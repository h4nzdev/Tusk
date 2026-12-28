import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  FolderClosed,
  ImagePlus,
  Lock,
  Plus,
  Search,
  Share2,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { AiIssueCard } from '../components/AiIssueCard'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { assistantService, getAuthToken, githubService } from '../services'
import { PROJECT_TONE, projectProgress, taskStats, tasksForProject } from '../lib/derive'
import {
  Badge,
  Button,
  DatePicker,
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
        <div className="project-card__ident">
          {project.logo ? (
            <img src={project.logo} alt={`${project.client} logo`} className="project-card__logo" />
          ) : null}
          <div className="project-card__title-wrap">
            <h3 className="project-card__title">{project.name}</h3>
            <p className="project-card__client">{project.client}</p>
          </div>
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
        {project.category ? <Badge tone="blue">{project.category}</Badge> : null}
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

const CATEGORIES = ['Web app', 'Mobile app', 'API / Backend', 'Desktop', 'Design system', 'Other']

const MOCK_GITHUB_REPOS = [
  { repo: 'hanz/bidit-mobile', name: 'Bidit Mobile App', category: 'Mobile app', description: 'Cross-platform mobile marketplace app with real-time bidding.' },
  { repo: 'hanz/bidit-web', name: 'Bidit Web Portal', category: 'Web app', description: 'Customer-facing storefront and seller dashboard.' },
  { repo: 'hanz/tusk-api', name: 'Tusk Core API', category: 'API / Backend', description: 'REST API, auth, and webhook sync service.' },
]

const HEADER_WORDS = new Set(['milestone', 'milestones', 'phase', 'phases', 'title', 'name', 'task', 'deliverable'])

function parseMilestonesText(raw, isCsv = false) {
  const lines = String(raw || '').split(/\r?\n/)
  const out = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    if (isCsv || (lines.length === 1 && line.includes(','))) {
      // Split CSV row respecting double quotes
      const cells = line.match(/("([^"]|"")*"|[^,]+)/g) || []
      const cleaned = cells.map((c) => c.trim().replace(/^"|"$/g, '').replace(/""/g, '"').trim()).filter(Boolean)
      if (lines.length === 1) {
        out.push(...cleaned)
      } else if (cleaned[0]) {
        if (i === 0 && HEADER_WORDS.has(cleaned[0].toLowerCase())) continue
        out.push(cleaned[0])
      }
    } else {
      const cleaned = line.replace(/^[-*•\u2022]\s+/, '').replace(/^\d+[.)]\s+/, '').trim()
      if (cleaned && !(i === 0 && HEADER_WORDS.has(cleaned.toLowerCase()))) out.push(cleaned)
    }
  }
  return [...new Set(out)].slice(0, 20)
}

function generateMilestones(name, desc, category = '') {
  const text = `${category} ${name} ${desc}`.toLowerCase()
  if (/\b(mobile|ios|android|flutter|react native)\b/.test(text)) {
    return [
      'App architecture & auth setup',
      'Core screens & navigation',
      'API integration & offline state',
      'Device QA & store submission',
    ]
  }
  if (/\b(api|backend|server|database)\b/.test(text)) {
    return [
      'Schema & endpoint specification',
      'Core API & auth implementation',
      'Integration tests & rate limits',
      'Staging deploy & monitoring',
    ]
  }
  if (/\b(design system)\b/.test(text)) {
    return [
      'Tokens & typography foundations',
      'Core UI primitives & states',
      'Documentation & usage stories',
      'Package release & adoption',
    ]
  }
  return [
    'Discovery & technical scope',
    'UI architecture & core build',
    'Client review & polish',
    'Launch & handoff',
  ]
}

export function Projects() {
  const { projects, tasks, createProject, toast, hasPaidPlan } = useApp()
  const { navigate } = useRouter()
  const freeLimitReached = !hasPaidPlan && projects.length >= 1
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('recent')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', client: '', category: 'Web app', logo: '', description: '', repo: '', repoSummary: '', dueDate: '', milestones: [] })
  const [milestoneDraft, setMilestoneDraft] = useState('')
  const [error, setError] = useState('')
  const [ghRepos, setGhRepos] = useState([])
  const [ghConnected, setGhConnected] = useState(false)
  const [ghLoading, setGhLoading] = useState(false)
  const [ghConnecting, setGhConnecting] = useState(false)
  const [analyzingRepo, setAnalyzingRepo] = useState(false)
  const [repoInsight, setRepoInsight] = useState(null)
  const [creating, setCreating] = useState(false)
  const fileInputRef = useRef(null)
  const logoInputRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const status = params.get('github')
    if (!status) return
    if (status === 'connected') {
      toast('GitHub connected', 'success', 'Pick a repository to import.')
      navigate('/projects/new')
    } else if (status === 'error') {
      toast('GitHub connection failed', 'error', (params.get('reason') || 'unknown').replace(/_/g, ' '))
    }
    params.delete('github')
    params.delete('reason')
    const clean = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`)
  }, [toast])

  useEffect(() => {
    if (!modalOpen || !getAuthToken()) return
    let cancelled = false
    setGhLoading(true)
    githubService
      .listRepos()
      .then((res) => {
        if (cancelled) return
        setGhRepos(Array.isArray(res?.repos) ? res.repos : [])
        setGhConnected(true)
      })
      .catch(() => {
        if (cancelled) return
        setGhRepos([])
        setGhConnected(false)
      })
      .finally(() => {
        if (!cancelled) setGhLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [modalOpen])

  const connectGithubForImport = async () => {
    if (!getAuthToken()) {
      toast('Sign in to backend first', 'error', 'Sign out and sign back in with your email/Google account so your session has a backend token.')
      return
    }
    setGhConnecting(true)
    try {
      const res = await githubService.getConnectUrl('/projects')
      if (res?.url) window.location.assign(res.url)
    } catch (err) {
      toast('Could not connect GitHub', 'error', err.message)
      setGhConnecting(false)
    }
  }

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

  const appendMilestones = (items) => {
    if (!items.length) return 0
    let added = 0
    setForm((current) => {
      const existing = new Set(current.milestones.map((m) => m.toLowerCase()))
      const fresh = items.filter((item) => !existing.has(item.toLowerCase()))
      added = fresh.length
      return fresh.length ? { ...current, milestones: [...current.milestones, ...fresh] } : current
    })
    return added
  }

  const addDraftMilestone = () => {
    const items = parseMilestonesText(milestoneDraft, false)
    if (!items.length) return
    appendMilestones(items)
    setMilestoneDraft('')
  }

  const handleMilestonePaste = (event) => {
    const pasted = event.clipboardData?.getData('text') || ''
    if (!pasted.includes('\n') && !pasted.includes(',')) return
    const items = parseMilestonesText(pasted, pasted.includes(','))
    if (items.length > 1) {
      event.preventDefault()
      appendMilestones(items)
      setMilestoneDraft('')
      toast(`Added ${items.length} milestones from paste`, 'success')
    }
  }

  const handleMilestoneFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const isCsv = file.name.toLowerCase().endsWith('.csv')
    const raw = await file.text()
    const items = parseMilestonesText(raw, isCsv)
    if (!items.length) {
      toast('No milestones found in file', 'neutral')
      return
    }
    appendMilestones(items)
    toast(`Imported ${items.length} milestones from ${file.name}`, 'success')
  }

  const analyzeRepoWithAI = async (targetRepo = form.repo) => {
    const slug = String(targetRepo || '').trim()
    if (!slug) {
      toast('Enter or pick a GitHub repo first', 'error')
      return
    }
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'AI repo analysis requires a backend session.')
      return
    }
    if (analyzingRepo) return
    setAnalyzingRepo(true)
    setError('')
    try {
      const res = await assistantService.analyzeRepo(slug)
      const a = res?.analysis
      if (a) {
        setForm((current) => ({
          ...current,
          repo: a.repo || current.repo,
          name: a.name || current.name,
          category: a.category || current.category,
          description: a.description || current.description,
          repoSummary: a.repoSummary || current.repoSummary,
          milestones: a.milestones?.length ? a.milestones : current.milestones,
        }))
        setRepoInsight({
          repo: a.repo,
          summary: a.repoSummary || a.description,
          filesRead: Array.isArray(res.filesRead) ? res.filesRead : [],
          stack: Array.isArray(res.stack) ? res.stack : [],
          milestonesCount: a.milestones?.length || 0,
        })
        toast(
          res.hasReadme ? 'Analyzed README & codebase' : 'Analyzed repository structure',
          'success',
          `Filled details and ${a.milestones?.length || 0} milestones from ${a.repo}.`,
        )
      }
    } catch (err) {
      setError(err.message)
      toast('Could not analyze repo', 'error', err.message)
    } finally {
      setAnalyzingRepo(false)
    }
  }

  const handleAutoGenerate = async () => {
    if (form.repo.trim() && getAuthToken()) {
      await analyzeRepoWithAI(form.repo)
      return
    }
    const items = generateMilestones(form.name, form.description, form.category)
    appendMilestones(items)
    toast('Milestones auto-generated', 'success')
  }

  const pickGithubRepo = (item) => {
    const slug = item.fullName || item.repo
    const prettyName = item.name || slug.split('/')[1]?.replace(/[-_]+/g, ' ') || slug
    setRepoInsight(null)
    setForm((current) => ({
      ...current,
      repo: slug,
      name: current.name || prettyName,
      category: item.category || current.category,
      description: current.description || item.description || '',
    }))
    toast(`Imported ${slug}`, 'success')
  }

  const handleRepoChange = (raw) => {
    const cleaned = raw.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
    const repoName = cleaned.includes('/') ? cleaned.split('/')[1] : ''
    setRepoInsight(null)
    setForm((current) => ({
      ...current,
      repo: cleaned,
      name: current.name || (repoName ? repoName.replace(/[-_]+/g, ' ') : ''),
    }))
  }

  const handleLogoFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast('Choose an image file (PNG, JPG, SVG, WebP)', 'neutral')
      return
    }
    if (file.size > 1_500_000) {
      toast('Logo must be under 1.5 MB', 'neutral')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((current) => ({ ...current, logo: reader.result }))
      }
    }
    reader.readAsDataURL(file)
  }

  const submitProject = async (event) => {
    event.preventDefault()
    if (creating) return
    if (!form.name.trim() || !form.client.trim()) {
      setError('Project name and client are required.')
      return
    }
    const extra = milestoneDraft.trim()
    const payload = extra ? { ...form, milestones: [...form.milestones, extra] } : form
    setCreating(true)
    const project = await createProject(payload)
    setCreating(false)
    if (!project) return
    setModalOpen(false)
    setForm({ name: '', client: '', category: 'Web app', logo: '', description: '', repo: '', repoSummary: '', dueDate: '', milestones: [] })
    setRepoInsight(null)
    setMilestoneDraft('')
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
          {freeLimitReached ? (
            <p className="muted" style={{ marginTop: 8, fontSize: 12.5 }}>
              Free plan: you can keep 1 project. Pay to add more projects and unlock sharing.
            </p>
          ) : null}
        </div>
        <div className="page-head__actions">
          {freeLimitReached ? (
            <Button variant="primary" icon={Lock} onClick={() => navigate('/upgrade')}>
              Upgrade to add more (₱99)
            </Button>
          ) : (
            <Button variant="primary" icon={Plus} onClick={() => navigate('/projects/new')}>
              New project
            </Button>
          )}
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
            action={projects.length===0 ? (<Button variant="primary" onClick={() => navigate('/projects/new')}>Create project</Button>) : (<Button variant="secondary" onClick={() => { setQuery(''); setFilter('All') }}>Clear filters</Button>)}
          />
        ) : (
          <motion.div className="project-grid" layout key="grid">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                tasks={tasks}
                onOpen={open}
                onShare={(id) => {
                  if (!hasPaidPlan) {
                    toast('Sharing is locked', 'error', 'Pay to share projects with your client.')
                    return
                  }
                  navigate(`/projects/${id}/sharing`)
                }}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <Modal
        open={modalOpen}
        onClose={() => { if (!creating) setModalOpen(false) }}
        title="New project"
        description={getAuthToken() ? 'Saved to your Tusk workspace.' : 'Projects are stored in this browser session only.'}
        footer={
          <>
            <span className="modal__footer-spacer" />
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={creating}>Cancel</Button>
            <Button variant="primary" type="submit" form="project-form" disabled={creating}>
              {creating ? 'Creating…' : 'Create project'}
            </Button>
          </>
        }
      >
        <form id="project-form" className="form" onSubmit={submitProject}>
          <Field
            label="Import from GitHub"
            htmlFor="project-repo"
            hint={
              ghConnected
                ? 'Select one of your GitHub repositories or paste any owner/repo URL to prefill.'
                : 'Paste a public owner/repo URL, or connect GitHub to import your private & public repos.'
            }
          >
            <span className="input-with-icon">
              <GithubIcon size={15} aria-hidden="true" />
              <input
                id="project-repo"
                className="input"
                value={form.repo}
                onChange={(event) => handleRepoChange(event.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
              />
            </span>
            <div className="milestone-tools">
              {ghConnected ? (
                ghRepos.length > 0 ? (
                  <>
                    <select
                      className="gh-select"
                      value={ghRepos.some((r) => r.fullName === form.repo) ? form.repo : ''}
                      onChange={(e) => {
                        const chosen = ghRepos.find((r) => r.fullName === e.target.value)
                        if (chosen) pickGithubRepo(chosen)
                      }}
                      aria-label="Import from your GitHub repositories"
                      style={{ flex: 1, minWidth: 220 }}
                    >
                      <option value="">Choose from your GitHub repos ({ghRepos.length})…</option>
                      {ghRepos.map((r) => (
                        <option key={r.fullName} value={r.fullName}>
                          {r.fullName}{r.private ? ' (private)' : ''}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {ghLoading ? 'Loading your GitHub repositories…' : 'No repositories found on your GitHub account.'}
                  </span>
                )
              ) : (
                <button
                  type="button"
                  className="milestone-tool"
                  onClick={connectGithubForImport}
                  disabled={ghConnecting || ghLoading}
                >
                  <GithubIcon size={12} aria-hidden="true" />
                  {ghConnecting ? 'Redirecting to GitHub…' : ghLoading ? 'Checking GitHub…' : 'Connect GitHub to browse your repos'}
                </button>
              )}
              <button
                type="button"
                className="milestone-tool"
                onClick={() => analyzeRepoWithAI()}
                disabled={analyzingRepo || !form.repo.trim()}
                title="Reads README.md, package.json, and folder structure with Groq AI"
              >
                {repoInsight ? <CheckCircle2 size={12} aria-hidden="true" /> : <Sparkles size={12} aria-hidden="true" />}
                {analyzingRepo ? 'Reading README & code…' : repoInsight ? 'Analyzed · Re-analyze' : 'Analyze README & code with AI'}
              </button>
            </div>
            {repoInsight ? (
              <div className="repo-insight" role="status">
                <div className="repo-insight__head">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <strong>AI understands {repoInsight.repo}</strong>
                  {repoInsight.milestonesCount > 0 ? (
                    <Badge tone="green">{repoInsight.milestonesCount} milestones drafted</Badge>
                  ) : null}
                </div>
                {repoInsight.summary ? <p className="repo-insight__summary">{repoInsight.summary}</p> : null}
                <div className="repo-insight__meta">
                  {repoInsight.filesRead.length > 0 ? (
                    <span>Read: <b>{repoInsight.filesRead.join(', ')}</b></span>
                  ) : null}
                  {repoInsight.stack.length > 0 ? (
                    <span className="repo-insight__stack">
                      {repoInsight.stack.map((tech) => (
                        <span key={tech} className="tag tag--muted">{tech}</span>
                      ))}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </Field>
          <div className="form-grid">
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
            <Field label="Category" htmlFor="project-category">
              <Select
                id="project-category"
                value={form.category}
                onChange={(category) => setForm({ ...form, category })}
                options={CATEGORIES}
              />
            </Field>
          </div>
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
              <DatePicker
                id="project-due"
                value={form.dueDate}
                onChange={(dueDate) => setForm({ ...form, dueDate })}
                placeholder="Pick a target date"
              />
            </Field>
          </div>
          <Field label="Company logo" htmlFor="project-logo" hint="Optional. Shown on the project card, header, and client view.">
            <div className="logo-picker">
              <div className="logo-picker__preview" aria-hidden="true">
                {form.logo ? (
                  <img src={form.logo} alt="" />
                ) : (
                  <span>{(form.client || form.name || 'CO').trim().slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <input
                ref={logoInputRef}
                id="project-logo"
                type="file"
                accept="image/*"
                onChange={handleLogoFile}
                hidden
              />
              <Button variant="secondary" size="sm" icon={ImagePlus} onClick={() => logoInputRef.current?.click()}>
                {form.logo ? 'Change logo' : 'Upload logo'}
              </Button>
              {form.logo ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setForm((current) => ({ ...current, logo: '' }))}
                >
                  Remove
                </button>
              ) : null}
            </div>
          </Field>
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
          <Field label="Milestones" htmlFor="project-milestone" hint="Type, paste a list/CSV, upload a .txt/.csv file, or auto-generate.">
            <div className="milestone-add milestone-add--modal">
              <input
                id="project-milestone"
                className="input"
                value={milestoneDraft}
                onChange={(event) => setMilestoneDraft(event.target.value)}
                onPaste={handleMilestonePaste}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    addDraftMilestone()
                  }
                }}
                placeholder="e.g. Phase 1 — Auth & Setup (or paste list)"
              />
              <Button variant="secondary" size="sm" icon={Plus} onClick={addDraftMilestone} disabled={!milestoneDraft.trim()}>
                Add
              </Button>
            </div>
            <div className="milestone-tools">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.csv,text/plain,text/csv"
                onChange={handleMilestoneFile}
                hidden
              />
              <button type="button" className="milestone-tool" onClick={() => fileInputRef.current?.click()}>
                <Upload size={12} aria-hidden="true" /> Import .txt / .csv
              </button>
              <button type="button" className="milestone-tool milestone-tool--ai" onClick={handleAutoGenerate}>
                <Sparkles size={12} aria-hidden="true" /> Auto-generate
              </button>
            </div>
            {form.milestones.length > 0 ? (
              <div className="milestone-drafts">
                {form.milestones.map((label, idx) => (
                  <span key={`${label}-${idx}`} className="milestone-draft">
                    <span>{idx + 1}. {label}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          milestones: current.milestones.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </Field>
          <AiIssueCard error={error} onBeforeNavigate={() => setModalOpen(false)} />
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

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  ImagePlus,
  Lock,
  Plus,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { assistantService, getAuthToken, githubService } from '../services'
import { Badge, Button, ConfirmModal, DatePicker, Field, Segmented, Select, Switch } from '../components/ui'
import { AiIssueCard } from '../components/AiIssueCard'

const CATEGORIES = [
  { value: 'Web app', label: 'Web app' },
  { value: 'Mobile app', label: 'Mobile app' },
  { value: 'API / Backend', label: 'API / Backend' },
  { value: 'Design system', label: 'Design system' },
  { value: 'Desktop app', label: 'Desktop app' },
  { value: 'Internal tool', label: 'Internal tool' },
]

function parseMilestonesText(raw, isCsv) {
  const lines = String(raw || '').split(/\r?\n/)
  const out = []
  const seen = new Set()
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const cells = isCsv ? trimmed.split(',').map((c) => c.replace(/^["']|["']$/g, '').trim()) : [trimmed]
    for (const cell of cells) {
      const cleaned = cell.replace(/^[-*•\d.)\s]+/, '').trim()
      if (!cleaned) continue
      if (isCsv && /^(milestone|phase|name|title)$/i.test(cleaned)) continue
      const key = cleaned.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        out.push(cleaned)
      }
    }
  }
  return out
}

function fallbackMilestones(category) {
  if (category === 'API / Backend') {
    return ['Architecture & data schema', 'Auth & core endpoints', 'Testing & error handling', 'Production deployment']
  }
  if (category === 'Mobile app') {
    return ['App shell & navigation', 'Core screens & API sync', 'Offline & polish', 'Store release']
  }
  return ['Discovery & scope', 'Core build & integrations', 'QA & client review', 'Launch & handoff']
}

const DRAFT_STORAGE_KEY = 'tusk-new-project-draft'

const EMPTY_FORM = {
  name: '',
  client: '',
  clientEmail: '',
  category: 'Web app',
  logo: '',
  description: '',
  repo: '',
  repoSummary: '',
  dueDate: '',
  milestones: [],
}

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch { /* ignore */ }
}

export function NewProject() {
  const { projects, createProject, hasPaidPlan, toast } = useApp()
  const { navigate, query, setQuery } = useRouter()
  const freeLimitReached = !hasPaidPlan && projects.length >= 1
  const savedDraft = useMemo(() => readDraft(), [])

  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...(savedDraft?.form || {}) }))
  const [milestoneDraft, setMilestoneDraft] = useState(() => savedDraft?.milestoneDraft || '')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  const [ghRepos, setGhRepos] = useState([])
  const [ghSearch, setGhSearch] = useState('')
  const [ghConnected, setGhConnected] = useState(false)
  const [ghLoading, setGhLoading] = useState(false)
  const [ghPage, setGhPage] = useState(1)
  const [ghHasMore, setGhHasMore] = useState(false)
  const [ghLoadingMore, setGhLoadingMore] = useState(false)
  const [visibleRepos, setVisibleRepos] = useState(12)
  const [ghConnecting, setGhConnecting] = useState(false)
  const [autoAnalyze, setAutoAnalyze] = useState(() => Boolean(savedDraft?.autoAnalyze))
  const [analyzingRepo, setAnalyzingRepo] = useState(false)
  const [repoInsight, setRepoInsight] = useState(() => savedDraft?.repoInsight || null)
  const leftTab = query?.tab === 'insight' || query?.tab === 'repos'
    ? query.tab
    : (savedDraft?.leftTab || (savedDraft?.repoInsight ? 'insight' : 'repos'))
  const setLeftTab = (next) => setQuery({ tab: next })
  const [analyzePromptRepo, setAnalyzePromptRepo] = useState('')

  const fileInputRef = useRef(null)
  const logoInputRef = useRef(null)

  const hasUnsavedWork = Boolean(
    repoInsight ||
      form.name.trim() ||
      form.client.trim() ||
      form.clientEmail.trim() ||
      form.dueDate ||
      form.description.trim() ||
      form.repo.trim() ||
      form.milestones.length > 0 ||
      milestoneDraft.trim(),
  )

  useEffect(() => {
    try {
      if (hasUnsavedWork) {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ form, repoInsight, autoAnalyze, leftTab, milestoneDraft }),
        )
      } else {
        localStorage.removeItem(DRAFT_STORAGE_KEY)
      }
    } catch { /* ignore */ }
  }, [form, repoInsight, autoAnalyze, leftTab, milestoneDraft, hasUnsavedWork])

  useEffect(() => {
    if (!hasUnsavedWork || creating) return undefined
    const onBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [hasUnsavedWork, creating])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const status = params.get('github')
    if (!status) return
    if (status === 'connected') {
      toast('GitHub connected', 'success', 'Pick any repository on the left to import.')
    } else if (status === 'error') {
      toast('GitHub connection failed', 'error', (params.get('reason') || 'unknown').replace(/_/g, ' '))
    }
    params.delete('github')
    params.delete('reason')
    const clean = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`)
  }, [toast])

  useEffect(() => {
    if (!getAuthToken()) return
    let cancelled = false
    setGhLoading(true)
    githubService
      .listRepos(1)
      .then((res) => {
        if (cancelled) return
        setGhRepos(Array.isArray(res?.repos) ? res.repos : [])
        setGhPage(res?.page || 1)
        setGhHasMore(Boolean(res?.hasMore))
        setGhConnected(true)
      })
      .catch(() => {
        if (cancelled) return
        setGhRepos([])
        setGhHasMore(false)
        setGhConnected(false)
      })
      .finally(() => {
        if (!cancelled) setGhLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filteredRepos = useMemo(() => {
    const term = ghSearch.trim().toLowerCase()
    if (!term) return ghRepos
    return ghRepos.filter((r) => `${r.fullName} ${r.language} ${r.description}`.toLowerCase().includes(term))
  }, [ghRepos, ghSearch])

  const loadMoreRepos = async () => {
    if (visibleRepos < filteredRepos.length) {
      setVisibleRepos((count) => count + 20)
      return
    }
    if (!ghHasMore || ghLoadingMore) return
    setGhLoadingMore(true)
    try {
      const nextPage = ghPage + 1
      const res = await githubService.listRepos(nextPage)
      const incoming = Array.isArray(res?.repos) ? res.repos : []
      setGhRepos((current) => {
        const seen = new Set(current.map((r) => r.fullName))
        return [...current, ...incoming.filter((r) => !seen.has(r.fullName))]
      })
      setGhPage(res?.page || nextPage)
      setGhHasMore(Boolean(res?.hasMore))
      setVisibleRepos((count) => count + 20)
    } catch (err) {
      toast('Could not load more repos', 'error', err.message)
    } finally {
      setGhLoadingMore(false)
    }
  }

  const connectGithub = async () => {
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'GitHub OAuth requires a backend session.')
      return
    }
    setGhConnecting(true)
    try {
      const res = await githubService.getConnectUrl('/projects/new')
      if (res?.url) window.location.assign(res.url)
    } catch (err) {
      toast('Could not connect GitHub', 'error', err.message)
      setGhConnecting(false)
    }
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
    setLeftTab('insight')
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
          systemAbout: a.systemAbout || a.description,
          architecture: a.architecture || a.repoSummary,
          keyFeatures: Array.isArray(a.keyFeatures) ? a.keyFeatures : [],
          filesRead: Array.isArray(res.filesRead) ? res.filesRead : [],
          stack: Array.isArray(res.stack) ? res.stack : [],
          milestonesCount: a.milestones?.length || 0,
        })
        toast(
          res.hasReadme ? 'Analyzed README & codebase' : 'Analyzed repository structure',
          'success',
          `Filled project details & ${a.milestones?.length || 0} milestones from ${a.repo}.`,
        )
      }
    } catch (err) {
      setError(err.message)
      toast('Could not analyze repo', 'error', err.message)
    } finally {
      setAnalyzingRepo(false)
    }
  }

  const importRepo = (repoItem) => {
    const slug = repoItem.fullName
    const prettyName = slug.split('/')[1]?.replace(/[-_]+/g, ' ') || slug
    setRepoInsight(null)
    setForm((current) => ({
      ...current,
      repo: slug,
      name: prettyName,
      description: repoItem.description || current.description,
    }))
    if (autoAnalyze) {
      analyzeRepoWithAI(slug)
    } else {
      setAnalyzePromptRepo(slug)
    }
  }

  const handleRepoInput = (raw) => {
    const cleaned = raw.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
    const repoName = cleaned.includes('/') ? cleaned.split('/')[1] : ''
    setRepoInsight(null)
    setForm((current) => ({
      ...current,
      repo: cleaned,
      name: current.name || (repoName ? repoName.replace(/[-_]+/g, ' ') : ''),
    }))
  }

  const appendMilestones = (items) => {
    if (!items.length) return
    setForm((current) => {
      const existing = new Set(current.milestones.map((m) => m.toLowerCase()))
      const fresh = items.filter((item) => !existing.has(item.toLowerCase()))
      return fresh.length ? { ...current, milestones: [...current.milestones, ...fresh] } : current
    })
  }

  const addDraftMilestone = () => {
    const items = parseMilestonesText(milestoneDraft, false)
    if (!items.length) return
    appendMilestones(items)
    setMilestoneDraft('')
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
    if (freeLimitReached) {
      toast('Free plan limit', 'error', 'Upgrade to Tusk Complete to add more than 1 project.')
      navigate('/upgrade')
      return
    }
    if (!form.name.trim() || !form.client.trim()) {
      setError('Project name and client or owner are required.')
      return
    }
    const extra = milestoneDraft.trim()
    const payload = extra ? { ...form, milestones: [...form.milestones, extra] } : form
    setCreating(true)
    const project = await createProject(payload)
    setCreating(false)
    if (!project) return
    clearDraft()
    navigate(`/projects/${project.id}`)
  }

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">New Project</p>
          <h1 className="page-title">Let’s set up your project</h1>
          <p className="page-head__desc">
            Import a GitHub repository so Tusk AI can read your README &amp; codebase, or configure a project manually.
          </p>
        </div>
        <div className="page-head__actions">
          <Button variant="secondary" onClick={() => { clearDraft(); navigate('/projects') }} disabled={creating}>
            Cancel
          </Button>
          {freeLimitReached ? (
            <Button variant="primary" icon={Lock} onClick={() => navigate('/upgrade')}>
              Upgrade to add more (₱99)
            </Button>
          ) : (
            <Button variant="primary" type="submit" form="new-project-form" disabled={creating}>
              {creating ? 'Creating…' : 'Create project'}
            </Button>
          )}
        </div>
      </header>

      <div className="new-project-grid">
        {/* Left column: Vercel-style Import Git Repository */}
        <div className="stack">
          <section className="card">
            <div className="card__head">
              <div>
                <h2 className="card__title">Import Git Repository</h2>
                <p className="card__desc">Pick a repo to auto-fill details &amp; milestones from its README and stack.</p>
              </div>
              {ghConnected ? <Badge tone="green">Connected</Badge> : null}
            </div>

            <div className="new-project-repo-input">
              <span className="input-with-icon" style={{ flex: 1 }}>
                <GithubIcon size={15} aria-hidden="true" />
                <input
                  className="input"
                  value={form.repo}
                  onChange={(e) => handleRepoInput(e.target.value)}
                  placeholder="owner/repo or https://github.com/owner/repo"
                  aria-label="GitHub repository URL"
                />
              </span>
              <Button
                variant={repoInsight ? 'secondary' : 'primary'}
                size="sm"
                icon={repoInsight ? CheckCircle2 : Sparkles}
                disabled={analyzingRepo || !form.repo.trim()}
                onClick={() => analyzeRepoWithAI()}
              >
                {analyzingRepo ? 'Analyzing…' : repoInsight ? 'Re-analyze' : 'Analyze'}
              </Button>
            </div>

            <div style={{ marginTop: 10 }}>
              <Switch
                checked={autoAnalyze}
                onChange={setAutoAnalyze}
                label="Auto-analyze with AI on import"
                description="Off by default to save your daily AI requests. Turn on to analyze automatically when clicking Import."
              />
            </div>

            <div style={{ marginTop: 12 }}>
              <Segmented
                label="Import panel view"
                value={leftTab}
                onChange={setLeftTab}
                options={[
                  { value: 'repos', label: ghConnected ? `Repositories (${ghRepos.length})` : 'Repositories' },
                  { value: 'insight', label: repoInsight ? 'AI Insights ✓' : 'AI Insights' },
                ]}
              />
            </div>

            {leftTab === 'insight' ? (
              analyzingRepo ? (
                <div className="repo-insight" role="status">
                  <div className="repo-insight__head">
                    <Sparkles size={15} aria-hidden="true" />
                    <strong>Reading README, package.json &amp; key source files for {form.repo}…</strong>
                  </div>
                </div>
              ) : repoInsight ? (
                <div className="repo-insight" role="status">
                  <div className="repo-insight__head">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <strong>What AI understands about {repoInsight.repo}</strong>
                    {repoInsight.milestonesCount > 0 ? (
                      <Badge tone="green">{repoInsight.milestonesCount} phases</Badge>
                    ) : null}
                  </div>
                  {repoInsight.systemAbout ? (
                    <div className="repo-insight__block">
                      <span className="repo-insight__label">The system is about</span>
                      <p className="repo-insight__summary">{repoInsight.systemAbout}</p>
                    </div>
                  ) : null}
                  {repoInsight.keyFeatures?.length > 0 ? (
                    <div className="repo-insight__block">
                      <span className="repo-insight__label">Key features detected</span>
                      <ul className="repo-insight__features">
                        {repoInsight.keyFeatures.map((feat) => (
                          <li key={feat}>{feat}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {repoInsight.architecture ? (
                    <div className="repo-insight__block">
                      <span className="repo-insight__label">Architecture</span>
                      <p className="repo-insight__summary">{repoInsight.architecture}</p>
                    </div>
                  ) : null}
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
              ) : (
                <div className="gh-import-connect">
                  <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                    No repository analyzed yet. Pick a repository or paste a GitHub URL above, then click <b>Analyze</b> to inspect its README, dependencies, and key source files.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Sparkles}
                    disabled={!form.repo.trim() || analyzingRepo}
                    onClick={() => analyzeRepoWithAI()}
                  >
                    Analyze {form.repo.trim() || 'repository'}
                  </Button>
                </div>
              )
            ) : ghConnected ? (
              <>
                <label className="search-field" style={{ marginTop: 10 }}>
                  <Search size={14} aria-hidden="true" />
                  <input
                    value={ghSearch}
                    onChange={(e) => setGhSearch(e.target.value)}
                    placeholder="Filter your repositories…"
                    aria-label="Filter GitHub repositories"
                  />
                </label>
                <ul className="gh-import-list">
                  {filteredRepos.slice(0, visibleRepos).map((repo) => {
                    const selected = form.repo === repo.fullName
                    return (
                      <li key={repo.fullName} className={`gh-import-row ${selected ? 'is-selected' : ''}`}>
                        <span className="gh-import-row__icon"><GithubIcon size={15} aria-hidden="true" /></span>
                        <span className="gh-import-row__body">
                          <span className="gh-import-row__name mono">
                            {repo.fullName}
                            {repo.private ? <Lock size={11} aria-hidden="true" /> : null}
                            {repo.isCollaborator ? <Badge tone="blue">Collab</Badge> : null}
                          </span>
                          <span className="gh-import-row__meta">
                            {repo.language || 'Code'}{repo.description ? ` · ${repo.description}` : ''}
                          </span>
                        </span>
                        <Button
                          variant={selected ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={analyzingRepo}
                          onClick={() => importRepo(repo)}
                        >
                          {selected && analyzingRepo ? 'Reading…' : selected ? 'Imported' : 'Import'}
                        </Button>
                      </li>
                    )
                  })}
                  {filteredRepos.length === 0 ? (
                    <li className="muted" style={{ padding: '14px 8px', fontSize: 13 }}>
                      {ghLoading ? 'Loading repositories…' : 'No repositories match that search.'}
                    </li>
                  ) : null}
                </ul>
                {visibleRepos < filteredRepos.length || ghHasMore ? (
                  <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="muted" style={{ fontSize: 12 }}>
                      Showing {Math.min(visibleRepos, filteredRepos.length)} of {filteredRepos.length}{ghHasMore ? '+' : ''} repositories
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={loadMoreRepos}
                      disabled={ghLoadingMore}
                    >
                      {ghLoadingMore ? 'Loading more…' : visibleRepos < filteredRepos.length ? 'Load more' : 'Fetch more from GitHub'}
                    </Button>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="gh-import-connect">
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                  Connect your GitHub account to browse private &amp; public repositories, or paste any public repo URL above.
                </p>
                <Button variant="secondary" size="sm" icon={GithubIcon} onClick={connectGithub} disabled={ghConnecting || ghLoading}>
                  {ghConnecting ? 'Redirecting to GitHub…' : ghLoading ? 'Checking GitHub…' : 'Connect GitHub'}
                </Button>
              </div>
            )}
          </section>
        </div>

        {/* Right column: Configure Project */}
        <section className="card">
          <div className="card__head">
            <div>
              <h2 className="card__title">Configure Project</h2>
              <p className="card__desc">Customize project details, client info, and delivery milestones.</p>
            </div>
          </div>

          <form id="new-project-form" className="form" onSubmit={submitProject}>
            <div className="form-grid">
              <Field label="Project name" htmlFor="np-name" required>
                <input
                  id="np-name"
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Meridian Checkout Rebuild"
                />
              </Field>
              <Field label="Category" htmlFor="np-category">
                <Select
                  id="np-category"
                  value={form.category}
                  onChange={(category) => setForm({ ...form, category })}
                  options={CATEGORIES}
                />
              </Field>
            </div>

            <div className="form-grid">
              <Field label="Client or owner" htmlFor="np-client" required>
                <input
                  id="np-client"
                  className="input"
                  value={form.client}
                  onChange={(e) => setForm({ ...form, client: e.target.value })}
                  placeholder="Client, company, or project owner"
                />
              </Field>
              <Field
                label="Client email"
                htmlFor="np-client-email"
                hint="Optional — sends email alerts for updates, milestones & messages."
              >
                <input
                  id="np-client-email"
                  type="email"
                  className="input"
                  value={form.clientEmail}
                  onChange={(e) => setForm({ ...form, clientEmail: e.target.value })}
                  placeholder="client@company.com"
                />
              </Field>
            </div>

            <div className="form-grid">
              <Field label="Target date" htmlFor="np-due">
                <DatePicker
                  id="np-due"
                  value={form.dueDate}
                  onChange={(dueDate) => setForm({ ...form, dueDate })}
                  placeholder="Pick a target date"
                />
              </Field>
            </div>

            <Field label="Company logo" htmlFor="np-logo" hint="Optional. Shown on the project card, header, and client view.">
              <div className="logo-picker">
                <div className="logo-picker__preview" aria-hidden="true">
                  {form.logo ? <img src={form.logo} alt="" /> : <span>{(form.client || form.name || 'CO').trim().slice(0, 2).toUpperCase()}</span>}
                </div>
                <input ref={logoInputRef} id="np-logo" type="file" accept="image/*" onChange={handleLogoFile} hidden />
                <Button variant="secondary" size="sm" icon={ImagePlus} onClick={() => logoInputRef.current?.click()}>
                  {form.logo ? 'Change logo' : 'Upload logo'}
                </Button>
                {form.logo ? (
                  <button type="button" className="link-btn" onClick={() => setForm((c) => ({ ...c, logo: '' }))}>Remove</button>
                ) : null}
              </div>
            </Field>

            <Field label="Short description" htmlFor="np-desc">
              <textarea
                id="np-desc"
                className="input input--textarea"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What are you building and for whom?"
              />
            </Field>

            <Field label="Milestones" htmlFor="np-milestone" hint="Press Enter to add, import a .txt/.csv list, or auto-generate from your repo.">
              <div className="milestone-add">
                <input
                  id="np-milestone"
                  className="input"
                  value={milestoneDraft}
                  onChange={(e) => setMilestoneDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addDraftMilestone()
                    }
                  }}
                  placeholder="Add a milestone phase…"
                />
                <Button variant="secondary" size="sm" type="button" icon={Plus} onClick={addDraftMilestone} disabled={!milestoneDraft.trim()}>
                  Add
                </Button>
              </div>
              <div className="milestone-tools">
                <input ref={fileInputRef} type="file" accept=".txt,.csv,text/plain,text/csv" onChange={handleMilestoneFile} hidden />
                <button type="button" className="milestone-tool" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={12} aria-hidden="true" /> Import .txt / .csv
                </button>
                <button
                  type="button"
                  className="milestone-tool"
                  disabled={analyzingRepo}
                  onClick={() => {
                    if (form.repo.trim() && getAuthToken()) analyzeRepoWithAI(form.repo)
                    else appendMilestones(fallbackMilestones(form.category))
                  }}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  {analyzingRepo ? 'Drafting…' : form.repo.trim() ? 'Draft from repo with AI' : 'Use starter phases'}
                </button>
              </div>
              {form.milestones.length > 0 ? (
                <ol className="milestone-chips">
                  {form.milestones.map((item, idx) => (
                    <li key={`${item}-${idx}`} className="milestone-chip">
                      <span className="milestone-chip__num">{idx + 1}</span>
                      <span className="milestone-chip__text">{item}</span>
                      <button
                        type="button"
                        className="milestone-chip__remove"
                        aria-label={`Remove ${item}`}
                        onClick={() => setForm((c) => ({ ...c, milestones: c.milestones.filter((_, i) => i !== idx) }))}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
            </Field>

            <AiIssueCard error={error} />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 6 }}>
              <Button variant="secondary" type="button" onClick={() => { clearDraft(); navigate('/projects') }} disabled={creating}>
                Cancel
              </Button>
              {freeLimitReached ? (
                <Button variant="primary" type="button" icon={Lock} onClick={() => navigate('/upgrade')}>
                  Upgrade to add more (₱99)
                </Button>
              ) : (
                <Button variant="primary" type="submit" disabled={creating}>
                  {creating ? 'Creating…' : 'Create project'}
                </Button>
              )}
            </div>
          </form>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(analyzePromptRepo)}
        onClose={() => setAnalyzePromptRepo('')}
        onConfirm={() => {
          const target = analyzePromptRepo
          setAnalyzePromptRepo('')
          if (target) analyzeRepoWithAI(target)
        }}
        title="Analyze this import with AI?"
        description={`Let Tusk AI read ${analyzePromptRepo}'s README, package.json, and key source files to draft your project summary and milestones? Uses 1 AI request (unlimited with your own Groq key in Settings).`}
        confirmLabel="Yes, analyze with AI"
        cancelLabel="Skip for now"
        confirmVariant="primary"
        confirmIcon={Sparkles}
      />
    </div>
  )
}

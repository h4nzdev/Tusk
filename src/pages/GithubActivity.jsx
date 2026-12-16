import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock3,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Info,
  Lock,
  MessageSquare,
  Plug,
  RefreshCw,
  Search,
  Unlink,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { getMockGithubActivity } from '../data/mock'
import { getAuthToken, githubService } from '../services'
import { Badge, Button, EmptyState, Segmented } from '../components/ui'

function timeLabel(date) {
  return date.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
}

function CommitList({ items }) {
  return (
    <ul className="gh-list">
      {items.map((item) => (
        <li className="gh-row" key={`${item.repo}-${item.sha}-${item.message}`}>
          <span className="gh-row__icon"><GitCommitHorizontal size={15} aria-hidden="true" /></span>
          <span className="gh-row__body">
            {item.url ? (
              <a className="gh-row__title" href={item.url} target="_blank" rel="noreferrer">{item.message}</a>
            ) : (
              <span className="gh-row__title">{item.message}</span>
            )}
            <span className="gh-row__meta">
              <span className="mono">{item.sha}</span> · {item.author} · {item.repo}
            </span>
          </span>
          <span className="gh-row__stats mono">{item.stats}</span>
          <span className="gh-row__time">{item.time}</span>
        </li>
      ))}
    </ul>
  )
}

function PullList({ items }) {
  return (
    <ul className="gh-list">
      {items.map((item) => (
        <li className="gh-row gh-row--stack" key={`${item.repo}-${item.number}`}>
          <span className={`gh-row__icon gh-row__icon--${item.state === 'Merged' ? 'merged' : 'open'}`}>
            <GitPullRequest size={15} aria-hidden="true" />
          </span>
          <span className="gh-row__body">
            {item.url ? (
              <a className="gh-row__title" href={item.url} target="_blank" rel="noreferrer">
                {item.title} <span className="gh-row__number">#{item.number}</span>
              </a>
            ) : (
              <span className="gh-row__title">
                {item.title} <span className="gh-row__number">#{item.number}</span>
              </span>
            )}
            <span className="gh-row__meta">
              <span className="mono">{item.repo}</span> · {item.branch} · {item.author}
              {item.stats ? ` · ${item.stats}` : ''}
            </span>
          </span>
          <span className="gh-row__badges">
            <Badge tone={item.state === 'Merged' ? 'purple' : item.state === 'Open' ? 'green' : 'gray'}>{item.state}</Badge>
            <Badge tone={item.checks === 'Passing' ? 'green' : 'gray'}>
              {item.checks === 'Passing' ? <CheckCircle2 size={11} aria-hidden="true" /> : <AlertCircle size={11} aria-hidden="true" />}
              {item.checks}
            </Badge>
          </span>
          <span className="gh-row__time">{item.updated}</span>
        </li>
      ))}
    </ul>
  )
}

function IssueList({ items }) {
  return (
    <ul className="gh-list">
      {items.map((item) => (
        <li className="gh-row gh-row--stack" key={`${item.repo}-${item.number}`}>
          <span className={`gh-row__icon gh-row__icon--${item.state === 'Open' ? 'issue' : 'closed'}`}>
            <CircleDot size={15} aria-hidden="true" />
          </span>
          <span className="gh-row__body">
            {item.url ? (
              <a className="gh-row__title" href={item.url} target="_blank" rel="noreferrer">
                {item.title} <span className="gh-row__number">#{item.number}</span>
              </a>
            ) : (
              <span className="gh-row__title">
                {item.title} <span className="gh-row__number">#{item.number}</span>
              </span>
            )}
            <span className="gh-row__meta">
              <span className="mono">{item.repo}</span> · opened by {item.author} · {item.updated}
            </span>
            <span className="gh-row__labels">
              {(item.labels || []).map((label) => (
                <span className="gh-label" key={label}>{label}</span>
              ))}
            </span>
          </span>
          <span className="gh-row__badges">
            <Badge tone={item.state === 'Open' ? 'orange' : 'gray'}>{item.state}</Badge>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function GithubActivity({ projectId = null, embedded = false }) {
  const { projects, updateProjectRepo, toast } = useApp()
  const { path, navigate } = useRouter()
  const [tab, setTab] = useState('commits')
  const [repoFilter, setRepoFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [lastChecked, setLastChecked] = useState(() => new Date())
  const [loading, setLoading] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [liveState, setLiveState] = useState(null)
  const [availableRepos, setAvailableRepos] = useState([])
  const [repoInput, setRepoInput] = useState('')
  const [linkingRepo, setLinkingRepo] = useState(false)

  const hasBackend = Boolean(getAuthToken())

  const fetchActivity = useCallback(
    async ({ silent = true } = {}) => {
      if (!hasBackend) return
      setLoading(true)
      try {
        const res = await githubService.getActivity(projectId)
        setLiveState(res)
        setLastChecked(new Date())
        if (!silent) toast('GitHub synced', 'success', 'Fetched latest commits, PRs, and issues.')
      } catch (err) {
        if (!silent) toast('GitHub sync failed', 'error', err.message)
      } finally {
        setLoading(false)
      }
    },
    [hasBackend, projectId, toast],
  )

  useEffect(() => {
    fetchActivity({ silent: true })
  }, [fetchActivity, projects.length])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const status = params.get('github')
    if (!status) return
    if (status === 'connected') {
      toast('GitHub connected', 'success', 'Your repositories and private feeds are now available.')
      fetchActivity({ silent: true })
    } else if (status === 'error') {
      const reason = params.get('reason') || 'unknown'
      toast('GitHub connection failed', 'error', reason.replace(/_/g, ' '))
    }
    params.delete('github')
    params.delete('reason')
    const clean = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`)
  }, [fetchActivity, toast])

  useEffect(() => {
    if (!hasBackend || !liveState?.githubConnected) {
      setAvailableRepos([])
      return
    }
    githubService
      .listRepos()
      .then((res) => setAvailableRepos(Array.isArray(res?.repos) ? res.repos : []))
      .catch(() => {})
  }, [hasBackend, liveState?.githubConnected])

  const handleConnectGithub = async () => {
    if (!hasBackend) {
      toast('Sign in with email first', 'error', 'GitHub OAuth requires a backend account session.')
      return
    }
    setConnecting(true)
    try {
      const res = await githubService.getConnectUrl(path || '/github')
      if (res?.url) window.location.assign(res.url)
    } catch (err) {
      toast('Could not start GitHub login', 'error', err.message)
      setConnecting(false)
    }
  }

  const handleDisconnectGithub = async () => {
    try {
      await githubService.disconnect()
      setAvailableRepos([])
      toast('GitHub disconnected', 'neutral')
      await fetchActivity({ silent: true })
    } catch (err) {
      toast('Could not disconnect GitHub', 'error', err.message)
    }
  }

  const handleLinkRepo = async (event) => {
    event.preventDefault()
    if (!project || !repoInput.trim()) return
    setLinkingRepo(true)
    const ok = await updateProjectRepo(project.id, repoInput.trim())
    setLinkingRepo(false)
    if (ok) {
      setRepoInput('')
      await fetchActivity({ silent: true })
    }
  }

  const mockRepos = useMemo(
    () =>
      projects
        .filter((p) => p.repo?.connected && p.repo?.name)
        .map((p) => {
          const activity = getMockGithubActivity(p.repo.name)
          return {
            projectId: p.id,
            name: p.repo.name,
            branch: p.repo.branch || 'main',
            language: activity.language,
            commits: activity.commits,
            pulls: activity.pulls,
            issues: activity.issues,
            error: null,
          }
        }),
    [projects],
  )

  const isLive = hasBackend && liveState !== null
  const repos = isLive ? (liveState.repos || []) : mockRepos
  const githubConnected = Boolean(liveState?.githubConnected)
  const githubUsername = liveState?.githubUsername || ''

  const relevant = useMemo(() => {
    const list = projectId ? repos.filter((repo) => repo.projectId === projectId) : repos
    return repoFilter === 'all' ? list : list.filter((repo) => repo.projectId === repoFilter)
  }, [projectId, repoFilter, repos])

  const project = projectId ? projects.find((item) => item.id === projectId) : null
  const connected = project ? project.repo?.connected : true
  const term = search.trim().toLowerCase()

  const commits = relevant.flatMap((repo) =>
    repo.commits
      .filter((item) => !term || `${item.message} ${item.author} ${repo.name} ${item.sha}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )
  const pulls = relevant.flatMap((repo) =>
    repo.pulls
      .filter((item) => !term || `${item.title} ${item.author} ${repo.name} ${item.branch}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )
  const issues = relevant.flatMap((repo) =>
    repo.issues
      .filter((item) => !term || `${item.title} ${item.author} ${repo.name} ${(item.labels || []).join(' ')}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )

  const current = tab === 'commits' ? commits : tab === 'pulls' ? pulls : issues
  const latest = commits.slice(0, 5)
  const openPulls = pulls.filter((p) => p.state === 'Open').length
  const openIssues = issues.filter((i) => i.state === 'Open').length
  const repoErrors = relevant.filter((r) => r.error)

  const handleRefresh = () => {
    if (hasBackend) {
      fetchActivity({ silent: false })
      return
    }
    setLastChecked(new Date())
    toast('Checked for latest changes', 'success', 'Demo data refreshed.')
  }

  const githubActionButton = githubConnected ? (
    <Button variant="secondary" icon={Unlink} onClick={handleDisconnectGithub}>
      Disconnect @{githubUsername}
    </Button>
  ) : (
    <Button variant="primary" icon={Plug} onClick={handleConnectGithub} disabled={connecting}>
      {connecting ? 'Redirecting…' : 'Connect GitHub'}
    </Button>
  )

  if (repos.length === 0 && !project) {
    return (
      <div className="page">
        <header className="page-head">
          <div className="page-head__text">
            <p className="eyebrow">Development</p>
            <h1 className="page-title">GitHub Activity</h1>
            <p className="page-head__desc">Connect your GitHub account or add a repository (owner/repo) to a project.</p>
          </div>
          <div className="page-head__actions">{githubActionButton}</div>
        </header>
        <EmptyState
          icon={GithubIcon}
          title="No repositories linked yet"
          description={
            githubConnected
              ? `Connected as @${githubUsername}. Open a project to link one of your GitHub repositories.`
              : 'Connect your GitHub account or add a repository (owner/repo) when creating a project.'
          }
          action={
            <Button variant="primary" onClick={() => navigate(projects.length ? `/projects/${projects[0].id}/github` : '/projects')}>
              Open projects
            </Button>
          }
        />
      </div>
    )
  }

  if (project && !connected) {
    return (
      <div className={embedded ? 'gh-embed' : 'page'}>
        {!embedded ? (
          <header className="page-head">
            <div className="page-head__text">
              <p className="eyebrow">Development</p>
              <h1 className="page-title">GitHub Activity</h1>
            </div>
            <div className="page-head__actions">{githubActionButton}</div>
          </header>
        ) : null}
        <section className="card">
          <EmptyState
            icon={GithubIcon}
            title="No repository linked"
            description={`Link a GitHub repository to ${project.name} to stream live commits, pull requests, and issues.`}
          />
          <form onSubmit={handleLinkRepo} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            {githubConnected && availableRepos.length > 0 ? (
              <select
                className="gh-select"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                aria-label="Choose a GitHub repository"
                style={{ flex: 1, minWidth: 220 }}
              >
                <option value="">Choose a repository from @{githubUsername}…</option>
                {availableRepos.map((r) => (
                  <option key={r.fullName} value={r.fullName}>
                    {r.fullName}{r.private ? ' (private)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="input"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
                aria-label="GitHub repository"
                style={{ flex: 1, minWidth: 220 }}
              />
            )}
            <Button variant="primary" type="submit" icon={Plug} disabled={linkingRepo || !repoInput.trim()}>
              {linkingRepo ? 'Linking…' : 'Link repository'}
            </Button>
            {!githubConnected ? githubActionButton : null}
          </form>
        </section>
      </div>
    )
  }

  return (
    <div className={embedded ? 'gh-embed' : 'page'}>
      {!embedded ? (
        <header className="page-head">
          <div className="page-head__text">
            <p className="eyebrow">Development</p>
            <h1 className="page-title">GitHub Activity</h1>
            <p className="page-head__desc">See the latest changes, pull requests, and issues for your project repositories.</p>
          </div>
          <div className="page-head__actions">
            {githubActionButton}
            <Button variant="secondary" icon={RefreshCw} onClick={handleRefresh} disabled={loading}>
              {loading ? 'Syncing…' : 'Refresh'}
            </Button>
          </div>
        </header>
      ) : null}

      {repoErrors.length > 0 ? (
        <div className="demo-banner demo-banner--top">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{repoErrors[0].name}: {repoErrors[0].error}</span>
        </div>
      ) : !isLive ? (
        <div className="demo-banner demo-banner--top">
          <Info size={14} aria-hidden="true" />
          <span>Sign in with a backend account to stream live GitHub data.</span>
        </div>
      ) : null}

      <div className="stat-grid">
        <div className="stat stat--blue"><div className="stat__top"><span className="stat__icon"><GitCommitHorizontal size={16} aria-hidden="true" /></span></div><p className="stat__value">{commits.length}</p><p className="stat__label">Commits</p><p className="stat__note">Latest changes</p></div>
        <div className="stat stat--purple"><div className="stat__top"><span className="stat__icon"><GitPullRequest size={16} aria-hidden="true" /></span></div><p className="stat__value">{pulls.length}</p><p className="stat__label">Pull requests</p><p className="stat__note">{openPulls} open</p></div>
        <div className="stat stat--orange"><div className="stat__top"><span className="stat__icon"><CircleDot size={16} aria-hidden="true" /></span></div><p className="stat__value">{issues.length}</p><p className="stat__label">Issues</p><p className="stat__note">{openIssues} open</p></div>
        <div className="stat stat--green"><div className="stat__top"><span className="stat__icon"><Clock3 size={16} aria-hidden="true" /></span></div><p className="stat__value">{timeLabel(lastChecked)}</p><p className="stat__label">Last synced</p><p className="stat__note">{isLive ? 'Live GitHub' : 'Demo'}</p></div>
      </div>

      <section className="card card--flush gh-main">
        <div className="gh-repos">
          {relevant.map((repo) => {
            const owner = projects.find((item) => item.id === repo.projectId)
            return (
              <div className="gh-repo" key={`${repo.projectId}-${repo.name}`}>
                <span className="gh-repo__icon"><GithubIcon size={15} aria-hidden="true" /></span>
                <span className="gh-repo__body">
                  <span className="gh-repo__name mono">{repo.name}</span>
                  <span className="gh-repo__meta">
                    {owner?.name} · <GitBranch size={11} aria-hidden="true" /> {repo.branch} · {repo.language}
                  </span>
                </span>
                <Badge tone={repo.error ? 'red' : isLive ? 'green' : 'gray'}>
                  {repo.error ? 'Error' : isLive ? (repo.private ? 'Private · Live' : 'Live') : 'Demo'}
                </Badge>
                {!projectId ? (
                  <button type="button" className="link-btn" onClick={() => navigate(`/projects/${repo.projectId}/github`)}>Project</button>
                ) : null}
              </div>
            )
          })}
        </div>
      </section>

      <div className="gh-layout">
        <section className="card card--flush gh-main">
          <div className="gh-toolbar gh-toolbar--inner">
            <Segmented
              label="GitHub view"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'commits', label: `Commits ${commits.length}` },
                { value: 'pulls', label: `Pull requests ${pulls.length}` },
                { value: 'issues', label: `Issues ${issues.length}` },
              ]}
            />
            <div className="gh-toolbar__right">
              <label className="search-field">
                <Search size={15} aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={`Search ${tab === 'commits' ? 'commits' : tab === 'pulls' ? 'pull requests' : 'issues'}`}
                  aria-label="Search activity"
                />
              </label>
              {!projectId ? (
                <select className="gh-select" value={repoFilter} onChange={(event) => setRepoFilter(event.target.value)} aria-label="Filter by repository">
                  <option value="all">All repositories</option>
                  {repos.map((repo) => {
                    const owner = projects.find((item) => item.id === repo.projectId)
                    return <option key={repo.projectId} value={repo.projectId}>{owner?.name ?? repo.name}</option>
                  })}
                </select>
              ) : null}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={`${tab}-${repoFilter}-${term}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              {current.length === 0 ? (
                <EmptyState icon={Search} title={loading ? 'Loading GitHub activity…' : term ? 'Nothing matches that search' : tab === 'commits' ? 'No commits yet' : tab === 'pulls' ? 'No pull requests yet' : 'No issues yet'} description={term ? 'Try a different word.' : 'No activity to show for this repository.'} compact />
              ) : tab === 'commits' ? (
                <CommitList items={commits} />
              ) : tab === 'pulls' ? (
                <PullList items={pulls} />
              ) : (
                <IssueList items={issues} />
              )}
            </motion.div>
          </AnimatePresence>
          <p className="card__footnote">
            {isLive
              ? githubConnected
                ? `Synced from GitHub as @${githubUsername}.`
                : 'Showing live public GitHub data. Connect your GitHub account for private repos and higher rate limits.'
              : 'Showing sample data.'}
          </p>
        </section>

        <aside className="gh-side">
          <section className="card">
            <div className="card__head card__head--stack">
              <h3 className="card__title">Latest changes</h3>
              <p className="card__desc">The newest commits across the selected repositories.</p>
            </div>
            <ul className="gh-latest">
              {latest.length === 0 ? <li className="muted">No commits to show.</li> : latest.map((item) => (
                <li className="gh-latest__item" key={`${item.repo}-${item.sha}-${item.message}`}>
                  <span className="gh-latest__dot" aria-hidden="true" />
                  <span className="gh-latest__body">
                    <span className="gh-latest__msg">{item.message}</span>
                    <span className="gh-latest__meta"><span className="mono">{item.repo}</span> · {item.time}</span>
                  </span>
                </li>
              ))}
            </ul>
            {embedded ? <Button variant="ghost" size="sm" icon={RefreshCw} onClick={handleRefresh} disabled={loading}>{loading ? 'Syncing…' : 'Refresh'}</Button> : null}
          </section>

          <section className="card">
            <h3 className="card__title">Connection</h3>
            <div className="gh-connection">
              <span className="gh-connection__state">
                {githubConnected ? <CheckCircle2 size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                {githubConnected ? `Connected as @${githubUsername}` : isLive ? 'Public API mode' : 'Not connected'}
              </span>
              <p className="card__desc">
                {githubConnected
                  ? 'Private repositories and higher GitHub API limits are active for your account.'
                  : 'Connect your GitHub account to access private repos and browse your repositories.'}
              </p>
            </div>
            <ul className="gh-requirements">
              <li><CheckCircle2 size={13} aria-hidden="true" /> Repository saved per project</li>
              <li><CheckCircle2 size={13} aria-hidden="true" /> Live commits, PRs &amp; issues</li>
              <li className={githubConnected ? '' : 'is-pending'}>
                {githubConnected ? <CheckCircle2 size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
                {githubConnected ? 'Private repo OAuth active' : 'GitHub OAuth (optional for public repos)'}
              </li>
            </ul>
            {embedded ? <div style={{ marginTop: 10 }}>{githubActionButton}</div> : null}
          </section>

          <section className="card">
            <h3 className="card__title">Assistant context</h3>
            <p className="card__desc">The assistant can use this activity in answers.</p>
            <div className="gh-context">
              <MessageSquare size={13} aria-hidden="true" />
              {commits.length + pulls.length + issues.length} activity items available
            </div>
            <Button variant="ghost" onClick={() => navigate(projectId ? `/projects/${projectId}/assistant` : '/assistant')}>
              Ask about this activity
            </Button>
          </section>
        </aside>
      </div>
    </div>
  )
}

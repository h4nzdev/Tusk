import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Info,
  Lock,
  MessageSquare,
  Plug,
  Search,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Badge, Button, DemoTag, EmptyState, Segmented } from '../components/ui'

function CommitList({ items }) {
  return (
    <ul className="gh-list">
      {items.map((item) => (
        <li className="gh-row" key={`${item.repo}-${item.sha}`}>
          <span className="gh-row__icon"><GitCommitHorizontal size={15} aria-hidden="true" /></span>
          <span className="gh-row__body">
            <span className="gh-row__title">{item.message}</span>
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
            <span className="gh-row__title">
              {item.title} <span className="gh-row__number">#{item.number}</span>
            </span>
            <span className="gh-row__meta">
              <span className="mono">{item.repo}</span> · {item.branch} · {item.author} · {item.stats}
            </span>
          </span>
          <span className="gh-row__badges">
            <Badge tone={item.state === 'Merged' ? 'purple' : 'green'}>{item.state}</Badge>
            <Badge tone={item.checks === 'Passing' ? 'green' : 'red'}>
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
            <span className="gh-row__title">
              {item.title} <span className="gh-row__number">#{item.number}</span>
            </span>
            <span className="gh-row__meta">
              <span className="mono">{item.repo}</span> · opened by {item.author} · {item.updated}
            </span>
            <span className="gh-row__labels">
              {item.labels.map((label) => (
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
  const { projects } = useApp()
  const { navigate } = useRouter()
  const [tab, setTab] = useState('commits')
  const [repoFilter, setRepoFilter] = useState('all')
  const [search, setSearch] = useState('')

  const repos = useMemo(() => projects.filter(p=>p.repo?.connected && p.repo?.name).map(p=>({ projectId:p.id, name:p.repo.name, branch:p.repo.branch||'main', language:'—', commits:[], pulls:[], issues:[] })), [projects])
  const relevant = useMemo(() => {
    const list = projectId ? repos.filter((repo) => repo.projectId === projectId) : repos
    return repoFilter === 'all' ? list : list.filter((repo) => repo.projectId === repoFilter)
  }, [projectId, repoFilter, repos])

  const project = projectId ? projects.find((item) => item.id === projectId) : null
  const connected = project ? project.repo.connected : true
  const term = search.trim().toLowerCase()

  const commits = relevant.flatMap((repo) =>
    repo.commits
      .filter((item) => !term || `${item.message} ${item.author} ${repo.name}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )
  const pulls = relevant.flatMap((repo) =>
    repo.pulls
      .filter((item) => !term || `${item.title} ${item.author} ${repo.name}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )
  const issues = relevant.flatMap((repo) =>
    repo.issues
      .filter((item) => !term || `${item.title} ${item.author} ${repo.name}`.toLowerCase().includes(term))
      .map((item) => ({ ...item, repo: repo.name })),
  )

  const current = tab === 'commits' ? commits : tab === 'pulls' ? pulls : issues

  if (repos.length===0 && !project) {
    return (<div className="page"><header className="page-head"><div className="page-head__text"><p className="eyebrow">Development</p><h1 className="page-title">GitHub Activity</h1><p className="page-head__desc">No repositories yet. Add a repository name when you create a project. Live GitHub sync needs a backend.</p></div></header><EmptyState icon={GithubIcon} title="No repositories recorded" description="Create a project and add a repository (owner/repo) to record it here." action={<Button variant="primary" onClick={() => navigate(projects.length?'/projects/'+projects[0].id:'/projects')}>Open projects</Button>} /></div>)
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
          </header>
        ) : null}
        <section className="card">
          <EmptyState
            icon={GithubIcon}
            title="No repository connected"
            description={`${project.name} has no repository linked yet. GitHub integration is outside this frontend scope.`}
            action={
              <Button variant="secondary" icon={Plug} disabled title="Coming soon — requires the GitHub app backend">
                Connect repository · Coming soon
              </Button>
            }
          />
          <div className="demo-banner">
            <Info size={14} aria-hidden="true" />
            Connecting repositories, reading commits and syncing branches need GitHub App credentials on a backend. Nothing is connected here.
          </div>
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
            <p className="page-head__desc">
              Repository activity across connected projects. This is sample data used by the project assistant.
            </p>
          </div>
          <div className="page-head__actions">
            <Button variant="secondary" icon={Plug} disabled title="Coming soon — requires the GitHub app backend">
              Connect repository · Coming soon
            </Button>
          </div>
        </header>
      ) : null}

      <div className="demo-banner demo-banner--top">
        <Info size={14} aria-hidden="true" />
        <span><strong>Demo data.</strong> No GitHub account is connected and nothing is synced live. Commits, pull requests and issues below are fixtures.</span>
        <DemoTag>Read-only sample</DemoTag>
      </div>

      <div className="gh-toolbar">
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
            <select
              className="gh-select"
              value={repoFilter}
              onChange={(event) => setRepoFilter(event.target.value)}
              aria-label="Filter by repository"
            >
              <option value="all">All repositories</option>
              {repos.map((repo) => {
                const owner = projects.find((item) => item.id === repo.projectId)
                return <option key={repo.projectId} value={repo.projectId}>{owner?.name ?? repo.name}</option>
              })}
            </select>
          ) : null}
        </div>
      </div>

      <div className="gh-layout">
        <section className="card card--flush gh-main">
          <div className="gh-repos">
            {relevant.map((repo) => {
              const owner = projects.find((item) => item.id === repo.projectId)
              return (
                <div className="gh-repo" key={repo.name}>
                  <span className="gh-repo__icon"><GithubIcon size={15} aria-hidden="true" /></span>
                  <span className="gh-repo__body">
                    <span className="gh-repo__name mono">{repo.name}</span>
                    <span className="gh-repo__meta">
                      {owner?.name} · <GitBranch size={11} aria-hidden="true" /> {repo.branch} · {repo.language}
                    </span>
                  </span>
                  <Badge tone="gray">Demo</Badge>
                  {!projectId ? (
                    <button type="button" className="link-btn" onClick={() => navigate(`/projects/${repo.projectId}/github`)}>
                      Project
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {current.length === 0 ? (
                <EmptyState icon={Search} title={term ? 'Nothing matches that search' : tab === 'commits' ? 'No commits yet' : tab === 'pulls' ? 'No pull requests yet' : 'No issues yet'} description={term ? 'Try a different term.' : 'When work lands on this repository, it will show here. For now this is sample data.'} compact />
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
            Timestamps and check results are fixtures, not live status.
          </p>
        </section>

        <aside className="gh-side">
          <section className="card">
            <h3 className="card__title">Connection</h3>
            <div className="gh-connection">
              <span className="gh-connection__state">
                <Lock size={14} aria-hidden="true" />
                Read-only demo
              </span>
              <p className="card__desc">
                Tusk will read repositories through a GitHub App. This build shows sample fixtures only, with no tokens or network calls.
              </p>
            </div>
            <ul className="gh-requirements">
              <li><CheckCircle2 size={13} aria-hidden="true" /> Repository connection state</li>
              <li><CheckCircle2 size={13} aria-hidden="true" /> Branch and latest commits</li>
              <li><CheckCircle2 size={13} aria-hidden="true" /> Pull request and issue states</li>
              <li className="is-pending"><Lock size={13} aria-hidden="true" /> Live sync (needs backend)</li>
            </ul>
            <Button variant="secondary" icon={Plug} disabled>Manage connection</Button>
          </section>

          <section className="card">
            <h3 className="card__title">Assistant context</h3>
            <p className="card__desc">
              These items are what the mock assistant cites when asked about development activity.
            </p>
            <div className="gh-context">
              <MessageSquare size={13} aria-hidden="true" />
              {commits.length + pulls.length + issues.length} activity items available
            </div>
            <Button
              variant="ghost"
              onClick={() => navigate(projectId ? `/projects/${projectId}/assistant` : '/assistant')}
            >
              Ask about this activity
            </Button>
          </section>
        </aside>
      </div>
    </div>
  )
}

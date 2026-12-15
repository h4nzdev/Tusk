import { motion } from 'framer-motion'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FileText,
  Lock,
  Sparkles,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import {
  formatDate,
  formatDateTime,
  PROJECT_TONE,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { AssistantChat } from '../components/AssistantChat'
import { Badge, Progress, Ring } from '../components/ui'
import { UpdateBody } from '../components/UpdateCard'
import { Brand } from '../components/Sidebar'

export function ClientView({ projectId }) {
  const { projects, tasks, updates, sharing } = useApp()
  const { navigate } = useRouter()
  const project = projects.find((item) => item.id === projectId)

  if (!project) {
    return (
      <div className="client-shell">
        <div className="client-empty">
          <Brand />
          <h1>This shared project is unavailable</h1>
          <p className="muted">The preview link may be incorrect or the project was removed from this demo session.</p>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/overview')}>
            <ArrowLeft size={14} /> Back to workspace
          </button>
        </div>
      </div>
    )
  }

  const stats = taskStats(tasksForProject(tasks, project.id))
  const published = updates
    .filter((update) => update.projectId === project.id && update.status === 'published')
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  const repo = project.repo?.connected && project.repo?.name ? { name: project.repo.name, pulls: [], commits: [] } : null
  const settings = sharing[project.id]
  const shareOn = settings?.enabled && !settings.revoked
  const lastUpdated = published[0]?.publishedAt

  return (
    <div className="client-shell">
      <header className="client-topbar">
        <Brand />
        <span className="client-topbar__divider" aria-hidden="true" />
        <span className="client-topbar__project">{project.name}</span>
        <Badge tone="blue">Client view · demo</Badge>
        <span className="client-topbar__spacer" />
        <span className="client-topbar__client">{project.client}</span>
        <button type="button" className="client-topbar__back" onClick={() => navigate(`/projects/${project.id}/sharing`)}>
          <ArrowLeft size={13} aria-hidden="true" /> Workspace
        </button>
      </header>

      <main className="client-main">
        {!shareOn ? (
          <div className="client-notice" role="status">
            <Lock size={14} aria-hidden="true" />
            This share link is currently disabled. You are seeing a developer preview of the client view.
          </div>
        ) : null}
        <div className="client-demo-note">
          Demo preview · no real access control, authentication or email delivery is implemented.
        </div>

        <motion.section
          className="client-hero"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 28 }}
        >
          <div className="client-hero__text">
            <p className="eyebrow">{project.client}</p>
            <h1 className="client-hero__title">{project.name}</h1>
            <p className="client-hero__desc">{project.description}</p>
            <div className="client-hero__meta">
              <Badge tone={PROJECT_TONE[project.status]} dot>{project.status}</Badge>
              <span><CalendarDays size={13} aria-hidden="true" /> Target {project.dueDate}</span>
              <span><FileText size={13} aria-hidden="true" /> Updated {formatDate(lastUpdated, { withYear: true })}</span>
            </div>
          </div>
          <div className="client-hero__ring">
            <Ring value={project.progress} size={116} stroke={9} tone="blue">
              <span className="ring__value tabular">{project.progress}%</span>
              <span className="ring__label">delivered</span>
            </Ring>
          </div>
        </motion.section>

        <div className="client-grid">
          <section className="card">
            <h2 className="card__title">Progress at a glance</h2>
            <p className="card__desc">Work completed against the agreed scope.</p>
            <div className="client-stats">
              <div className="client-stat">
                <span className="client-stat__value tabular">{stats.completed}</span>
                <span className="client-stat__label">Tasks complete</span>
              </div>
              <div className="client-stat">
                <span className="client-stat__value tabular">{stats.inProgress + stats.inReview}</span>
                <span className="client-stat__label">In progress</span>
              </div>
              <div className="client-stat">
                <span className="client-stat__value tabular">{stats.todo}</span>
                <span className="client-stat__label">Planned</span>
              </div>
            </div>
            <Progress value={project.progress} tone="blue" label="Overall delivery progress" />
            <ul className="client-milestones">
              {[
                ['Discovery & planning', 20],
                ['Build', 75],
                ['Review & launch', 100],
              ].map(([label, threshold]) => (
                <li key={label} className={project.progress >= threshold ? 'is-done' : ''}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{label}</span>
                  <span className="muted">{project.progress >= threshold ? 'Complete' : 'In progress'}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2 className="card__title">Repository highlights</h2>
            <p className="card__desc">Activity approved by your development team.</p>
            {repo ? (
              <>
                <div className="client-repo">
                  <GithubIcon size={15} aria-hidden="true" />
                  <span className="mono">{repo.name}</span>
                  <Badge tone="gray">Sample</Badge>
                </div>
                <ul className="client-activity">
                  {repo.pulls.filter((pull) => pull.state === 'Merged').map((pull) => (
                    <li key={pull.number}>
                      <span className="client-activity__dot" aria-hidden="true" />
                      <span>
                        <span className="client-activity__title">{pull.title}</span>
                        <span className="client-activity__meta">Merged · PR #{pull.number} · {pull.updated}</span>
                      </span>
                    </li>
                  ))}
                  {repo.commits.slice(0, 2).map((commit) => (
                    <li key={commit.sha}>
                      <span className="client-activity__dot" aria-hidden="true" />
                      <span>
                        <span className="client-activity__title">{commit.message}</span>
                        <span className="client-activity__meta">{commit.time} · {commit.sha}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="muted">No repository has been shared for this project.</p>
            )}
            <p className="card__footnote">Sample demo activity. Not a live GitHub feed.</p>
          </section>
        </div>

        <section className="client-section">
          <div className="client-section__head">
            <div>
              <h2 className="client-section__title">Project updates</h2>
              <p className="client-section__desc">Published notes from your development team, newest first.</p>
            </div>
            <Badge tone="gray">{published.length} published</Badge>
          </div>

          {published.length === 0 ? (
            <div className="client-empty-inline">
              <FileText size={18} aria-hidden="true" />
              <p>No updates have been published yet.</p>
            </div>
          ) : (
            <div className="client-updates">
              {published.map((update) => (
                <article className="client-update" key={update.id}>
                  <header className="client-update__head">
                    <div>
                      <p className="client-update__date">{formatDateTime(update.publishedAt)}</p>
                      <h3 className="client-update__title">{update.title}</h3>
                    </div>
                    <Badge tone="green" dot>Published</Badge>
                  </header>
                  <UpdateBody update={update} />
                  <footer className="client-update__foot">Written by {update.author}</footer>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="client-section">
          <div className="client-section__head">
            <div>
              <h2 className="client-section__title">
                <Sparkles size={17} aria-hidden="true" /> Ask about this project
              </h2>
              <p className="client-section__desc">
                Get a plain-language answer based on the updates and progress shared here. Demo responses only.
              </p>
            </div>
          </div>
          <div className="card card--flush client-assistant">
            <AssistantChat
              projectId={project.id}
              compact
              starterMessage={`Hi — I can explain ${project.name} using only the updates and progress shared with you. What would you like to know?`}
            />
          </div>
        </section>

        <footer className="client-footer">
          <Brand />
          <span>Client preview generated by Tusk · demo data</span>
          <span className="client-footer__sep" aria-hidden="true" />
          <span>{project.client}</span>
        </footer>
      </main>
    </div>
  )
}

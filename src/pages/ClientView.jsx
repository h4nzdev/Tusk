import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FileText,
  Lock,
  MessageSquare,
  Sparkles,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { mapApiMessage, mapApiProject, mapApiTask, mapApiUpdate, useApp } from '../state/store'
import { clientService } from '../services'
import { useRouter } from '../lib/router'
import {
  formatDate,
  formatDateTime,
  PROJECT_TONE,
  taskStats,
  tasksForProject,
} from '../lib/derive'
import { AssistantChat } from '../components/AssistantChat'
import { ProjectChat } from '../components/ProjectChat'
import { Badge, Progress, Ring, Segmented } from '../components/ui'
import { UpdateBody } from '../components/UpdateCard'
import { Brand } from '../components/Sidebar'

export function ClientView({ projectId }) {
  const { projects, tasks, updates, sharing, toast } = useApp()
  const { navigate } = useRouter()
  const [tab, setTab] = useState('overview')
  const [remote, setRemote] = useState(null)
  const [loadingRemote, setLoadingRemote] = useState(false)
  const localProject = projects.find((item) => item.id === projectId || item.shareToken === projectId)

  useEffect(() => {
    if (localProject || !projectId) return undefined
    let cancelled = false
    setLoadingRemote(true)
    clientService
      .getSharedProject(projectId)
      .then((res) => {
        if (cancelled) return
        setRemote({
          project: mapApiProject(res.project),
          tasks: (res.tasks || []).map((t) => mapApiTask(t)),
          updates: (res.updates || []).map((u) => mapApiUpdate(u, null, 'Team')),
          messages: (res.messages || []).map(mapApiMessage),
        })
      })
      .catch(() => {
        if (!cancelled) setRemote(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false)
      })
    return () => {
      cancelled = true
    }
  }, [localProject, projectId])

  const project = localProject || remote?.project
  const viewTasks = localProject ? tasks : (remote?.tasks ?? [])
  const viewUpdates = localProject ? updates : (remote?.updates ?? [])

  if (loadingRemote) {
    return (
      <div className="client-shell">
        <div className="client-empty">
          <Brand />
          <h1>Loading shared project…</h1>
        </div>
      </div>
    )
  }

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

  const handleSharedSend = async ({ text, senderName }) => {
    try {
      const res = await clientService.postMessage(projectId, { text, senderName })
      const msg = mapApiMessage(res.message)
      setRemote((current) => (current ? { ...current, messages: [...current.messages, msg] } : current))
    } catch (err) {
      toast('Could not send message', 'error', err.message)
    }
  }

  const stats = taskStats(tasksForProject(viewTasks, project.id))
  const published = viewUpdates
    .filter((update) => update.projectId === project.id && update.status === 'published')
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  const repo = project.repo?.connected && project.repo?.name ? { name: project.repo.name, pulls: [], commits: [] } : null
  const settings = sharing[project.id]
  const shareOn = localProject ? (settings?.enabled && !settings.revoked) : true
  const lastUpdated = published[0]?.publishedAt
  const isChatMode = tab === 'chat' || tab === 'ai'

  return (
    <div className={`client-shell ${isChatMode ? 'client-shell--chat' : ''}`}>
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

      <main className={`client-main ${isChatMode ? 'client-main--chat' : ''}`}>
        {!isChatMode && !shareOn ? (
          <div className="client-notice" role="status">
            <Lock size={14} aria-hidden="true" />
            This share link is currently disabled. You are seeing a developer preview of the client view.
          </div>
        ) : null}
        {!isChatMode ? (
          <>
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
                <div className="client-hero__brand">
                  {project.logo ? (
                    <img src={project.logo} alt={`${project.client} logo`} className="client-hero__logo" />
                  ) : null}
                  <p className="eyebrow">{project.client}</p>
                </div>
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
          </>
        ) : null}

        <div className="client-tabs">
          <Segmented
            label="Client view sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'Project overview' },
              { value: 'chat', label: 'Team chat' },
              { value: 'ai', label: 'AI Assistant' },
            ]}
          />
          <p className="client-tabs__hint">
            {tab === 'overview'
              ? 'Official progress and published updates from your team.'
              : tab === 'chat'
                ? 'Direct conversation with your development team.'
                : 'Separate AI Q&A based only on what is shared here.'}
          </p>
        </div>

        {tab === 'overview' ? (
          <>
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
                {(project.milestones?.length || 0) > 0 ? (
                  <ul className="client-milestones">
                    {project.milestones.map((m) => {
                      const linked = tasksForProject(viewTasks, project.id).filter((t) => t.milestoneId === m.id)
                      const linkedDone = linked.filter((t) => t.status === 'Completed').length
                      const milestonePercent = m.done ? 100 : linked.length ? Math.round((linkedDone / linked.length) * 100) : 0
                      return (
                        <li key={m.id} className={`client-milestone ${m.done ? 'is-done' : ''}`}>
                          <div className="client-milestone__head">
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span className="client-milestone__label">{m.label}</span>
                            <span className="muted client-milestone__pct">{milestonePercent}% · {m.done ? 'Complete' : linked.length ? 'In progress' : 'Not started'}</span>
                          </div>
                          {linked.length > 0 ? (
                            <ul className="client-milestone__tasks" aria-label={`Tasks for ${m.label}`}>
                              {linked.map((t) => (
                                <li key={t.id} className={`client-milestone__task ${t.status === 'Completed' ? 'is-done' : ''}`}>
                                  <span className="client-milestone__task-dot" aria-hidden="true" />
                                  <span className="client-milestone__task-title">{t.title}</span>
                                  <span className="client-milestone__task-status">{t.status}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="client-milestone__empty">No tasks added yet.</p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="muted" style={{ fontSize: 12.5 }}>No milestones added yet.</p>
                )}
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
          </>
        ) : tab === 'chat' ? (
          <section className="client-chat-full" aria-label="Team chat">
            <div className="card card--flush client-assistant client-assistant--full">
              <ProjectChat
                project={project}
                role="client"
                messagesOverride={localProject ? undefined : remote?.messages}
                onSend={localProject ? undefined : handleSharedSend}
              />
            </div>
          </section>
        ) : (
          <section className="client-chat-full" aria-label="AI Assistant">
            <div className="card card--flush client-assistant client-assistant--full">
              <AssistantChat
                projectId={project.id}
                starterMessage={`Hi — I can explain ${project.name} using only the updates and progress shared with you. What would you like to know?`}
              />
            </div>
          </section>
        )}

        {!isChatMode ? (
          <footer className="client-footer">
            <Brand />
            <span>Client preview generated by Tusk · demo data</span>
            <span className="client-footer__sep" aria-hidden="true" />
            <span>{project.client}</span>
          </footer>
        ) : null}
      </main>
    </div>
  )
}

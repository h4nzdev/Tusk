import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowUp,
  Brain,
  CheckCircle2,
  FileSearch,
  FileText,
  GitCommitHorizontal,
  GitPullRequest,
  ListChecks,
  Loader2,
  Sparkles,
  SquarePen,
  UserRound,
} from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import mascot from '../assets/mascot.webp'
import { assistantPrompts, assistantReplies, fallbackReply } from '../data/mock'
import { assistantService, clientService, getAuthToken } from '../services'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Badge, Button, Ring } from './ui'

function ProgressBlock({ block }) {
  return (
    <div className="genui genui--progress">
      <div className="genui__head">
        <p className="genui__title">{block.title}</p>
        <Badge tone="blue">{block.status}</Badge>
      </div>
      <div className="genui-progress">
        <Ring value={block.percent} size={64} stroke={6}>
          <span className="genui-progress__value tabular">{block.percent}%</span>
        </Ring>
        <div className="genui-progress__metrics">
          {block.metrics.map((metric) => (
            <div className="genui-metric" key={metric.label}>
              <span className="genui-metric__value">{metric.value}</span>
              <span className="genui-metric__label">{metric.label}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="genui__foot">{block.dueLabel}</p>
    </div>
  )
}

function TasksBlock({ block }) {
  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title"><ListChecks size={14} aria-hidden="true" /> {block.title}</p>
      </div>
      <ul className="genui-tasks">
        {block.tasks.map((task) => {
          const isDone =
            task.state === 'done' ||
            task.state === 'completed' ||
            /^(completed|done)\b/i.test(String(task.meta || '').trim())
          return (
            <li
              key={task.title}
              className={`${task.state === 'overdue' ? 'is-overdue' : ''} ${isDone ? 'is-done' : ''}`.trim()}
            >
              {isDone ? (
                <CheckCircle2
                  size={16}
                  aria-hidden="true"
                  style={{ color: 'var(--green, #16a34a)', flexShrink: 0, marginTop: 2 }}
                />
              ) : (
                <span className="genui-tasks__marker" aria-hidden="true" />
              )}
              <span className="genui-tasks__body">
                <span
                  className="genui-tasks__title"
                  style={isDone ? { textDecoration: 'line-through', opacity: 0.65 } : undefined}
                >
                  {task.title}
                </span>
                <span className="genui-tasks__meta">{task.meta}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function TimelineBlock({ block }) {
  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title">{block.title}</p>
      </div>
      <ol className="genui-timeline">
        {block.items.map((item) => (
          <li key={item.label} className={`genui-timeline__item genui-timeline__item--${item.state}`}>
            <span className="genui-timeline__dot" aria-hidden="true" />
            <span className="genui-timeline__body">
              <span className="genui-timeline__label">{item.label}</span>
              <span className="genui-timeline__meta">{item.meta}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function GithubBlock({ block }) {
  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title"><GithubIcon size={14} aria-hidden="true" /> {block.title}</p>
        <Badge tone={block.badge === 'Live' ? 'green' : 'gray'}>{block.badge || 'Sample data'}</Badge>
      </div>
      <ul className="genui-github">
        {block.items.map((item) => (
          <li key={item.meta}>
            <span className={`genui-github__dot genui-github__dot--${item.tone}`} aria-hidden="true" />
            <span className="genui-github__body">
              <span className="genui-github__repo">{item.repo}</span>
              <span className="genui-github__msg mono">{item.detail}</span>
            </span>
            <span className="genui-github__meta">{item.meta}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function StatsBlock({ block }) {
  const max = Math.max(...block.chart.map((point) => point.value))
  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title">{block.title}</p>
      </div>
      <div className="genui-stats">
        {block.stats.map((stat) => (
          <div className="genui-stat" key={stat.label}>
            <span className="genui-stat__value tabular">{stat.value}</span>
            <span className="genui-stat__label">{stat.label}</span>
          </div>
        ))}
      </div>
      <div className="genui-chart" aria-hidden="true">
        {block.chart.map((point, index) => (
          <span className="genui-chart__col" key={point.label}>
            <motion.span
              className="genui-chart__bar"
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(12, (point.value / max) * 100)}%` }}
              transition={{ delay: 0.05 * index, type: 'spring', stiffness: 180, damping: 22 }}
            />
            <span className="genui-chart__label">{point.label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function FeaturesBlock({ block }) {
  const total = block.items.reduce((sum, item) => sum + item.value, 0) || 1
  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title">{block.title}</p>
        <span className="genui__meta">{total} tasks</span>
      </div>
      <ul className="genui-features">
        {block.items.map((item, index) => (
          <li key={item.label}>
            <span className="genui-features__label">{item.label}</span>
            <span className="genui-features__track">
              <motion.span
                className={`genui-features__fill genui-features__fill--${item.tone}`}
                initial={{ width: 0 }}
                animate={{ width: `${(item.value / total) * 100}%` }}
                transition={{ delay: 0.04 * index, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              />
            </span>
            <span className="genui-features__value tabular">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TaskConfirmationsBlock({ block, onConfirmTask }) {
  const [doneIds, setDoneIds] = useState({})
  const [dismissedIds, setDismissedIds] = useState({})
  const [busyId, setBusyId] = useState('')
  const [busyAll, setBusyAll] = useState(false)

  const items = Array.isArray(block.items) ? block.items : []
  const pending = items.filter((item) => !doneIds[item.taskId] && !dismissedIds[item.taskId])

  const approveOne = async (item) => {
    if (!onConfirmTask || busyId) return
    setBusyId(item.taskId)
    const ok = await onConfirmTask(item)
    setBusyId('')
    if (ok) setDoneIds((cur) => ({ ...cur, [item.taskId]: true }))
  }

  const approveAll = async () => {
    if (!onConfirmTask || busyAll || !pending.length) return
    setBusyAll(true)
    for (const item of pending) {
      const ok = await onConfirmTask(item)
      if (ok) setDoneIds((cur) => ({ ...cur, [item.taskId]: true }))
    }
    setBusyAll(false)
  }

  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title"><CheckCircle2 size={14} aria-hidden="true" /> {block.title}</p>
        {pending.length > 1 ? (
          <Button variant="primary" size="sm" disabled={busyAll} onClick={approveAll}>
            {busyAll ? 'Marking…' : `Mark all (${pending.length})`}
          </Button>
        ) : null}
      </div>
      <ul className="genui-tasks">
        {items.map((item) => {
          const isDone = Boolean(doneIds[item.taskId])
          const isDismissed = Boolean(dismissedIds[item.taskId])
          return (
            <li key={item.taskId} className={isDone ? 'is-done' : ''} style={{ alignItems: 'flex-start', gap: 10 }}>
              {isDone ? (
                <CheckCircle2 size={16} aria-hidden="true" style={{ color: 'var(--green, #16a34a)', flexShrink: 0, marginTop: 2 }} />
              ) : (
                <span className="genui-tasks__marker" aria-hidden="true" />
              )}
              <span className="genui-tasks__body" style={{ flex: 1, minWidth: 0 }}>
                <span
                  className="genui-tasks__title"
                  style={isDone ? { textDecoration: 'line-through', opacity: 0.65 } : undefined}
                >
                  {item.title}
                </span>
                <span className="genui-tasks__meta">
                  {item.commitSha ? `${item.commitSha} · ` : ''}
                  {item.commitMessage || item.reason}
                </span>
                {item.reason && item.commitMessage ? (
                  <span className="genui-tasks__meta" style={{ opacity: 0.8 }}>{item.reason}</span>
                ) : null}
              </span>
              <span style={{ display: 'inline-flex', gap: 6, flexShrink: 0 }}>
                {isDone ? (
                  <Badge tone="green">Completed</Badge>
                ) : isDismissed ? (
                  <Badge tone="gray">Kept open</Badge>
                ) : (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyId === item.taskId || busyAll}
                      onClick={() => approveOne(item)}
                    >
                      {busyId === item.taskId ? 'Saving…' : 'Mark complete'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyId === item.taskId || busyAll}
                      onClick={() => setDismissedIds((cur) => ({ ...cur, [item.taskId]: true }))}
                    >
                      Keep open
                    </Button>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function UpdateDraftProposalBlock({ block, onCreateUpdateDraft, onOpenUpdate }) {
  const [state, setState] = useState('idle') // idle | saving-draft | saving-pub | saved-draft | saved-pub | dismissed
  const [createdId, setCreatedId] = useState('')

  const files = Array.isArray(block.filesChanged) ? block.filesChanged : []
  const draft = block.draft || {}

  const handleSave = async (mode) => {
    if (!onCreateUpdateDraft || state.startsWith('saving')) return
    setState(mode === 'published' ? 'saving-pub' : 'saving-draft')
    const created = await onCreateUpdateDraft(block, mode)
    if (created?.id) {
      setCreatedId(created.id)
      setState(mode === 'published' ? 'saved-pub' : 'saved-draft')
    } else {
      setState('idle')
    }
  }

  return (
    <div className="genui">
      <div className="genui__head">
        <p className="genui__title"><FileText size={14} aria-hidden="true" /> {block.title}</p>
        <Badge tone="blue">{block.projectName || 'Project'}</Badge>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          <strong>Detected push:</strong>{' '}
          <span className="mono">{block.commitSha}</span> · {block.commitMessage}
        </div>

        {files.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {files.slice(0, 6).map((f) => (
              <span
                key={f.filename}
                className="mono"
                title={`${f.status}: ${f.filename} (+${f.additions}/-${f.deletions})`}
                style={{
                  fontSize: 11,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'var(--surface-2, var(--bg-subtle))',
                  border: '1px solid var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                {f.filename.split('/').slice(-2).join('/')} <span style={{ opacity: 0.7 }}>+{f.additions}/-{f.deletions}</span>
              </span>
            ))}
            {files.length > 6 ? (
              <span className="muted" style={{ fontSize: 11, alignSelf: 'center' }}>+{files.length - 6} more</span>
            ) : null}
          </div>
        ) : null}

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'var(--surface-2, var(--bg-subtle))',
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{draft.title}</p>
          {draft.summary ? (
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>{draft.summary}</p>
          ) : null}
          {Array.isArray(draft.completed) && draft.completed.length > 0 ? (
            <ul style={{ margin: '2px 0 0', paddingLeft: 16, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {draft.completed.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {state === 'saved-draft' || state === 'saved-pub' ? (
            <>
              <Badge tone="green" dot>
                {state === 'saved-pub' ? 'Published to client portal' : 'Draft saved'}
              </Badge>
              {createdId && onOpenUpdate ? (
                <Button variant="secondary" size="sm" onClick={() => onOpenUpdate(createdId)}>
                  Open in editor
                </Button>
              ) : null}
            </>
          ) : state === 'dismissed' ? (
            <Badge tone="gray">Skipped</Badge>
          ) : (
            <>
              <Button
                variant="primary"
                size="sm"
                icon={FileText}
                disabled={state.startsWith('saving')}
                onClick={() => handleSave('draft')}
              >
                {state === 'saving-draft' ? 'Creating draft…' : 'Create draft update'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={state.startsWith('saving')}
                onClick={() => handleSave('published')}
              >
                {state === 'saving-pub' ? 'Publishing…' : 'Publish directly'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={state.startsWith('saving')}
                onClick={() => setState('dismissed')}
              >
                Dismiss
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const BLOCK_RENDERERS = {
  progress: ProgressBlock,
  tasks: TasksBlock,
  timeline: TimelineBlock,
  github: GithubBlock,
  stats: StatsBlock,
  features: FeaturesBlock,
  task_confirmations: TaskConfirmationsBlock,
  update_draft_proposal: UpdateDraftProposalBlock,
}

const SOURCE_ICONS = {
  Update: FileText,
  Task: ListChecks,
  Tasks: ListChecks,
  GitHub: GitPullRequest,
  Workspace: Sparkles,
}

function SourceChips({ sources }) {
  return (
    <div className="sources">
      <span className="sources__label">Sources</span>
      <ul className="sources__list">
        {sources.map((source) => {
          const Icon = SOURCE_ICONS[source.kind] ?? FileText
          return (
            <li key={`${source.kind}-${source.label}`} className="source-chip" title={`${source.kind} · ${source.meta}`}>
              <Icon size={12} aria-hidden="true" />
              <span className="source-chip__kind">{source.kind}</span>
              <span className="source-chip__label">{source.label}</span>
              <span className="source-chip__meta">{source.meta}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function renderInline(text) {
  const parts = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g
  let last = 0
  let match
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const token = match[0]
    const key = `${match.index}-${token.length}`
    if (token.startsWith('**')) parts.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    else if (token.startsWith('`')) parts.push(<code key={key}>{token.slice(1, -1)}</code>)
    else parts.push(<em key={key}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function FormattedText({ text }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trim()
    if (!line) {
      i += 1
      continue
    }

    if (/^[-*•]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i += 1
      }
      blocks.push(
        <ul key={`ul-${i}`} className="msg__list">
          {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
        </ul>,
      )
      continue
    }

    if (/^\d+\.\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push(
        <ol key={`ol-${i}`} className="msg__list">
          {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
        </ol>,
      )
      continue
    }

    if (/^#{1,3}\s+/.test(line)) {
      blocks.push(
        <p key={`h-${i}`} className="msg__heading">
          <strong>{renderInline(line.replace(/^#{1,3}\s+/, ''))}</strong>
        </p>,
      )
      i += 1
      continue
    }

    const para = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^([-*•]|\d+\.|#{1,3})\s+/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim())
      i += 1
    }
    blocks.push(<p key={`p-${i}`}>{renderInline(para.join(' '))}</p>)
  }

  return blocks.length ? <div className="msg__formatted">{blocks}</div> : <p>{text}</p>
}

function Message({ message, onConfirmTask, onCreateUpdateDraft, onOpenUpdate }) {
  const isUser = message.role === 'user'
  return (
    <motion.div
      className={`msg ${isUser ? 'msg--user' : 'msg--assistant'}`}
      initial={{ opacity: 0, y: 10, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
    >
      <span className={`msg__avatar ${isUser ? 'msg__avatar--user' : 'msg__avatar--ai'}`} aria-hidden="true">
        {isUser ? <UserRound size={15} /> : <img src={mascot} alt="" className="assistant__mascot" />}
      </span>
      <div className="msg__content">
        <div className={`msg__bubble ${isUser ? 'is-user' : ''}`}>
          {isUser ? <p>{message.text}</p> : <FormattedText text={message.text} />}
        </div>
        {message.blocks?.length ? (
          <div className="msg__blocks">
            {message.blocks.map((block) => {
              const Renderer = BLOCK_RENDERERS[block.type]
              return Renderer ? (
                <Renderer
                  key={`${message.id}-${block.type}-${block.title}`}
                  block={block}
                  onConfirmTask={onConfirmTask}
                  onCreateUpdateDraft={onCreateUpdateDraft}
                  onOpenUpdate={onOpenUpdate}
                />
              ) : null
            })}
          </div>
        ) : null}
        {message.sources?.length ? <SourceChips sources={message.sources} /> : null}
        <span className="msg__time">{isUser ? 'You' : 'Tusk assistant'} · {message.time}</span>
      </div>
    </motion.div>
  )
}

function buildLoadingSteps(prompt = '', project = null) {
  const lower = String(prompt || '').toLowerCase()
  const mentionsGithub = /\b(push|pushed|commit|commits|pr|pull|repo|github|code|file|files|branch|diff)\b/.test(lower)
  const mentionsDraft = /\b(draft|update|client|summary|summarize|summarise|report|recap)\b/.test(lower)
  const repoName = project?.repo?.connected && project?.repo?.name ? project.repo.name : ''
  const scopeLabel = project ? project.name : 'your workspace'

  return [
    {
      id: 'think',
      label: 'Thinking',
      detail: 'Understanding your request…',
      icon: Brain,
    },
    mentionsGithub || repoName
      ? {
          id: 'read-files',
          label: 'Reading repository & files',
          detail: repoName ? `Inspecting ${repoName} commits & changed files…` : 'Inspecting recent commits & changed files…',
          icon: GitCommitHorizontal,
        }
      : {
          id: 'read-workspace',
          label: 'Reading project data',
          detail: `Scanning tasks, milestones & updates in ${scopeLabel}…`,
          icon: FileSearch,
        },
    {
      id: 'analyze',
      label: 'Cross-checking progress',
      detail: `Matching open tasks and milestones for ${scopeLabel}…`,
      icon: ListChecks,
    },
    {
      id: 'generate',
      label: mentionsDraft ? 'Generating summary & draft' : 'Generating summary',
      detail: 'Composing answer and live workspace cards…',
      icon: Sparkles,
    },
  ]
}

function Loading({ prompt = '', project = null }) {
  const steps = useMemo(() => buildLoadingSteps(prompt, project), [prompt, project])
  const [stepIndex, setStepIndex] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const tick = setInterval(() => {
      const ms = Date.now() - start
      setElapsedMs(ms)
      if (ms < 650) setStepIndex(0)
      else if (ms < 1650) setStepIndex(1)
      else if (ms < 2850) setStepIndex(2)
      else setStepIndex(3)
    }, 120)
    return () => clearInterval(tick)
  }, [])

  const active = steps[Math.min(stepIndex, steps.length - 1)]
  const seconds = (elapsedMs / 1000).toFixed(1)

  return (
    <motion.div
      className="msg msg--assistant"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <span className="msg__avatar msg__avatar--ai ai-loader__avatar" aria-hidden="true">
        <img src={mascot} alt="" className="assistant__mascot" />
        <span className="ai-loader__pulse" />
      </span>
      <div className="msg__content" style={{ flex: 1, maxWidth: 440 }}>
        <div className="ai-loader" role="status" aria-live="polite" aria-label={`AI status: ${active.label}`}>
          <div className="ai-loader__head">
            <span className="ai-loader__orb" aria-hidden="true">
              <Sparkles size={13} />
            </span>
            <span className="ai-loader__headline ai-loader__shimmer">{active.label}…</span>
            <span className="ai-loader__timer tabular">{seconds}s</span>
          </div>

          <ol className="ai-loader__steps">
            {steps.map((step, idx) => {
              const Icon = step.icon
              const state = idx < stepIndex ? 'done' : idx === stepIndex ? 'active' : 'pending'
              return (
                <li key={step.id} className={`ai-loader__step is-${state}`}>
                  <span className="ai-loader__step-icon" aria-hidden="true">
                    {state === 'done' ? (
                      <CheckCircle2 size={13} />
                    ) : state === 'active' ? (
                      <Loader2 size={13} className="ai-loader__spin" />
                    ) : (
                      <Icon size={12} />
                    )}
                  </span>
                  <span className="ai-loader__step-body">
                    <span className="ai-loader__step-label">{step.label}</span>
                    {state === 'active' ? (
                      <span className="ai-loader__step-detail">{step.detail}</span>
                    ) : null}
                  </span>
                </li>
              )
            })}
          </ol>

          <div className="ai-loader__skeleton" aria-hidden="true">
            <span style={{ width: '92%' }} />
            <span style={{ width: '68%' }} />
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export function AssistantChat({ projectId, shareToken = '', compact = false, starterMessage }) {
  const { projects, updates, aiUsage, aiModules, updateTask, addUpdate, toast } = useApp()
  const { navigate } = useRouter()
  const project = projects.find((item) => item.id === projectId)
  const hasBackend = Boolean(getAuthToken() || shareToken)
  const storageKey = `tusk-ai-chat:${shareToken ? `client:${shareToken}` : (projectId || 'workspace')}`

  const buildWelcome = () => ({
    id: 'welcome',
    role: 'assistant',
    text:
      starterMessage ??
      (project
        ? `I can summarise ${project.name} for you — progress, blockers, tasks, and updates from your workspace. What would you like to know?`
        : 'Ask me about any project, task, milestone, or update in your Tusk workspace.'),
    sources: project
      ? [
          { kind: 'Update', label: latestUpdateTitle(updates, project.id), meta: 'Latest' },
          { kind: 'Workspace', label: `${project.client} project`, meta: hasBackend ? 'Live' : 'Demo' },
        ]
      : [{ kind: 'Workspace', label: hasBackend ? 'Tusk workspace' : 'Sample workspace data', meta: hasBackend ? 'Groq AI' : 'Demo' }],
    time: 'Now',
  })

  const [messages, setMessages] = useState(() => {
    try {
      const raw = sessionStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch { /* ignore */ }
    return [buildWelcome()]
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [pendingPrompt, setPendingPrompt] = useState('')
  const scrollRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-50)))
    } catch { /* ignore */ }
  }, [messages, storageKey])

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages, loading])

  const isClientOnly = Boolean(shareToken && !getAuthToken())
  const chatDisabled = !isClientOnly && aiModules?.chat === false
  const commitChecksEnabled = aiModules?.commitChecks !== false

  const suggestions = useMemo(() => {
    if (isClientOnly) {
      return [
        `How is ${project ? project.name.split(' ')[0] : 'this project'} progressing?`,
        'What shipped recently?',
        'Summarise the latest GitHub activity',
        'What is currently in progress?',
      ]
    }
    const commitPrompts = commitChecksEnabled
      ? ['Check my latest push & draft a client update', 'Did I push? Check my latest commits vs open tasks']
      : []
    if (project) {
      return [
        ...commitPrompts,
        `How is ${project.name.split(' ')[0]} progressing?`,
        'What is blocking this project?',
        'Summarise the latest GitHub activity',
      ].slice(0, 4)
    }
    return [...commitPrompts, ...assistantPrompts].slice(0, 4)
  }, [project, isClientOnly, commitChecksEnabled])

  const handleCreateUpdateDraft = async (block, mode = 'draft') => {
    const targetProjectId = block?.projectId || projectId || projects[0]?.id
    if (!targetProjectId) {
      toast('No project found', 'error', 'Create a project first.')
      return null
    }
    const draft = block?.draft || {}
    return addUpdate(
      {
        projectId: targetProjectId,
        milestoneId: '',
        title: draft.title || 'Progress update',
        summary: draft.summary || '',
        completed: Array.isArray(draft.completed) ? draft.completed : [],
        inProgress: Array.isArray(draft.inProgress) ? draft.inProgress : [],
        blockers: Array.isArray(draft.blockers) ? draft.blockers : [],
        relatedTaskIds: [],
        githubRefs: block?.commitSha ? [block.commitSha] : [],
        attachments: [],
      },
      mode === 'published' ? 'published' : 'draft',
    )
  }

  const handleConfirmComplete = async (item) => {
    if (!item?.taskId) return false
    try {
      if (shareToken && !getAuthToken()) {
        await clientService.updateTask(shareToken, item.taskId, { status: 'Completed' })
        toast('Task marked complete', 'success', item.title)
        return true
      }
      await updateTask(item.taskId, { status: 'Completed' })
      return true
    } catch (err) {
      toast('Could not mark complete', 'error', err.message)
      return false
    }
  }

  const send = async (text) => {
    const value = (text ?? input).trim()
    if (!value || loading) return
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const prior = messages.filter((m) => m.id !== 'welcome').map((m) => ({ role: m.role, text: m.text }))
    setMessages((current) => [
      ...current,
      { id: `u-${Date.now()}`, role: 'user', text: value, time: stamp },
    ])
    setInput('')
    setPendingPrompt(value)
    setLoading(true)

    if (getAuthToken() || shareToken) {
      try {
        const res = shareToken && !getAuthToken()
          ? await clientService.chat(shareToken, { message: value, history: prior })
          : await assistantService.chat({
              message: value,
              projectId: projectId || null,
              history: prior,
            })
        setMessages((current) => [
          ...current,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.reply,
            blocks: res.blocks,
            sources: res.sources,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ])
      } catch (err) {
        setMessages((current) => [
          ...current,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: `Could not reach Groq AI: ${err.message}`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ])
      } finally {
        setLoading(false)
      }
      return
    }

    timerRef.current = setTimeout(() => {
      const reply = assistantReplies.find((item) => item.match.test(value)) ?? fallbackReply
      setMessages((current) => [
        ...current,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
          blocks: reply.blocks,
          sources: reply.sources,
          time: stamp,
        },
      ])
      setLoading(false)
    }, 850)
  }

  const reset = () => {
    clearTimeout(timerRef.current)
    setLoading(false)
    try {
      sessionStorage.removeItem(storageKey)
    } catch { /* ignore */ }
    setMessages([buildWelcome()])
  }

  return (
    <div className={`assistant ${compact ? 'assistant--compact' : ''}`}>
      <div className="assistant__head">
        <div className="assistant__identity">
          <span className="assistant__mark">
            <img src={mascot} alt="" className="assistant__mascot" />
          </span>
          <span>
            <span className="assistant__name">Project assistant</span>
            <span className="assistant__meta">
              {project ? project.name : 'All projects'} · {hasBackend ? 'Groq AI' : 'mock responses'}
            </span>
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {hasBackend && aiUsage ? (
            <button
              type="button"
              className={`topbar-ai topbar-ai--sm ${
                aiUsage.unlimited
                  ? 'is-unlimited'
                  : aiUsage.remaining === 0
                    ? 'is-empty'
                    : aiUsage.remaining <= 1
                      ? 'is-low'
                      : ''
              }`}
              onClick={() => navigate('/settings?tab=ai')}
              title="Manage Groq API key in Settings"
            >
              <Sparkles size={12} aria-hidden="true" />
              <span className="tabular">
                {aiUsage.unlimited
                  ? aiUsage.byok ? 'Own key · Unlimited' : 'Unlimited'
                  : `${aiUsage.remaining}/${aiUsage.limit} left today`}
              </span>
            </button>
          ) : null}
          <Button variant="ghost" size="sm" icon={SquarePen} onClick={reset}>New chat</Button>
        </div>
      </div>

      <div className="assistant__scroll" ref={scrollRef}>
        <div className="assistant__messages">
          {messages.map((message) => (
            <Message
              key={message.id}
              message={message}
              onConfirmTask={handleConfirmComplete}
              onCreateUpdateDraft={handleCreateUpdateDraft}
              onOpenUpdate={(id) => navigate(`/updates/${id}`)}
            />
          ))}
          {loading ? <Loading key={pendingPrompt} prompt={pendingPrompt} project={project} /> : null}
        </div>
      </div>

      <div className="assistant__composer-wrap">
        {chatDisabled ? (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '9px 12px',
              marginBottom: 8,
              borderRadius: 10,
              background: 'var(--surface-2, var(--bg-subtle))',
              border: '1px solid var(--border)',
              fontSize: 12.5,
            }}
          >
            <span className="muted">Workspace AI Chat is paused to save tokens.</span>
            <button type="button" className="link-btn" onClick={() => navigate('/settings?tab=ai')}>
              Enable in Settings
            </button>
          </div>
        ) : (
          <div className="assistant__suggestions" aria-label="Suggested questions">
            {suggestions.map((question) => (
              <button
                key={question}
                type="button"
                className="suggestion"
                onClick={() => send(question)}
                disabled={loading}
              >
                {question}
              </button>
            ))}
          </div>
        )}
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault()
            if (!chatDisabled) send()
          }}
        >
          <label htmlFor="assistant-input" className="sr-only">Ask the project assistant</label>
          <textarea
            id="assistant-input"
            rows={1}
            value={input}
            disabled={chatDisabled}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                if (!chatDisabled) send()
              }
            }}
            placeholder={chatDisabled ? 'AI Chat paused in Settings → AI & GitHub' : 'Ask about progress, blockers, tasks…'}
          />
          <button type="submit" className="composer__send" aria-label="Send message" disabled={chatDisabled || !input.trim() || loading}>
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        </form>
        <p className="assistant__disclaimer">
          {hasBackend ? (
            aiUsage?.unlimited ? (
              'Powered by Groq AI · Unlimited requests active.'
            ) : aiUsage ? (
              <>
                Groq AI · <strong className="tabular">{aiUsage.remaining} of {aiUsage.limit}</strong> free requests left today.{' '}
                <button type="button" className="link-btn" onClick={() => navigate('/settings?tab=ai')}>
                  Add your own Groq key
                </button>{' '}
                for unlimited usage.
              </>
            ) : (
              'Powered by Groq AI · Reads your workspace & connected GitHub repo.'
            )
          ) : (
            'Demo assistant · answers are predefined mock responses using sample data. No AI model is connected.'
          )}
        </p>
      </div>
    </div>
  )
}

function latestUpdateTitle(updates, projectId) {
  const latest = updates
    .filter((update) => update.projectId === projectId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]
  return latest ? latest.title : 'No updates yet'
}

export { SourceChips }

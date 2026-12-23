import { useCallback, useEffect, useState } from 'react'
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Copy,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  Play,
  Plug,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { autopilotService, getAuthToken } from '../services'
import { Badge, Button, EmptyState, Segmented, Select, Switch } from './ui'

const DAYS = [
  { value: '0', label: 'Sunday' },
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
]

const STALE_OPTIONS = [
  { value: '0', label: 'Off' },
  { value: '3', label: 'After 3 days' },
  { value: '5', label: 'After 5 days' },
  { value: '7', label: 'After 7 days' },
  { value: '14', label: 'After 14 days' },
]

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function triggerLabel(trigger) {
  if (trigger === 'manual') return 'Manual run'
  if (trigger === 'poll') return 'Auto-sync'
  if (trigger === 'schedule') return 'Scheduled'
  return 'Webhook'
}

function eventBadge(event) {
  if (event === 'weekly_digest') return { label: 'Weekly digest', tone: 'blue' }
  if (event === 'overdue_watchdog') return { label: 'Overdue alert', tone: 'orange' }
  if (event === 'stale_watchdog') return { label: 'Stale reminder', tone: 'orange' }
  return null
}

function RunIcon({ event }) {
  if (event === 'weekly_digest') return <CalendarClock size={15} aria-hidden="true" />
  if (event === 'overdue_watchdog' || event === 'stale_watchdog') return <BellRing size={15} aria-hidden="true" />
  return <GitCommitHorizontal size={15} aria-hidden="true" />
}

export function AutopilotPanel({ project }) {
  const { toast } = useApp()
  const { navigate } = useRouter()
  const [config, setConfig] = useState(null)
  const [runs, setRuns] = useState([])
  const [branchInput, setBranchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [running, setRunning] = useState(false)
  const [digestBusy, setDigestBusy] = useState(false)
  const [watchdogBusy, setWatchdogBusy] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [showWebhookDetails, setShowWebhookDetails] = useState(false)

  const hasBackend = Boolean(getAuthToken())
  const hasRepo = Boolean(project?.repo?.connected && project?.repo?.name)

  const prependRuns = useCallback((incoming) => {
    const list = Array.isArray(incoming) ? incoming.filter(Boolean) : []
    if (!list.length) return
    setRuns((current) => {
      const ids = new Set(list.map((r) => r._id || r.id))
      return [...list, ...current.filter((r) => !ids.has(r._id || r.id))].slice(0, 20)
    })
  }, [])

  const load = useCallback(async () => {
    if (!hasBackend || !project?.id) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await autopilotService.get(project.id)
      setConfig(res?.autopilot || null)
      setBranchInput(res?.autopilot?.branch || '')
      setRuns(Array.isArray(res?.runs) ? res.runs : [])
    } catch (err) {
      toast('Could not load Autopilot', 'error', err.message)
    } finally {
      setLoading(false)
    }
  }, [hasBackend, project?.id, toast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onRun = (event) => {
      const detail = event.detail
      if (!detail || detail.projectId !== project?.id || !detail.run) return
      prependRuns([detail.run])
    }
    window.addEventListener('tusk:autopilot-run', onRun)
    return () => window.removeEventListener('tusk:autopilot-run', onRun)
  }, [prependRuns, project?.id])

  const patchConfig = async (patch, successTitle = 'Autopilot saved') => {
    if (saving || !hasBackend) return
    setSaving(true)
    try {
      const res = await autopilotService.update(project.id, patch)
      if (res?.autopilot) {
        setConfig(res.autopilot)
        setBranchInput(res.autopilot.branch || '')
      }
      toast(successTitle, 'success')
    } catch (err) {
      toast('Could not update Autopilot', 'error', err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleRunNow = async () => {
    if (running || !hasBackend) return
    setRunning(true)
    try {
      const res = await autopilotService.runNow(project.id)
      if (res?.run) {
        prependRuns([res.run])
        toast('Autopilot finished', 'success', res.run.summary)
      }
    } catch (err) {
      toast('Autopilot run failed', 'error', err.message)
    } finally {
      setRunning(false)
    }
  }

  const handleRunDigest = async () => {
    if (digestBusy || !hasBackend) return
    setDigestBusy(true)
    try {
      const res = await autopilotService.runDigestNow(project.id)
      if (res?.run) {
        prependRuns([res.run])
        toast('Weekly digest ready', 'success', res.run.summary)
      }
    } catch (err) {
      toast('Digest generation failed', 'error', err.message)
    } finally {
      setDigestBusy(false)
    }
  }

  const handleRunWatchdogs = async () => {
    if (watchdogBusy || !hasBackend) return
    setWatchdogBusy(true)
    try {
      const res = await autopilotService.runWatchdogsNow(project.id)
      if (Array.isArray(res?.runs) && res.runs.length) {
        prependRuns(res.runs)
        toast('Watchdog alerts sent', 'success', res.summary)
      } else {
        toast('All clear', 'success', res?.summary || 'No overdue tasks or stale client updates.')
      }
    } catch (err) {
      toast('Watchdog check failed', 'error', err.message)
    } finally {
      setWatchdogBusy(false)
    }
  }

  const handleConnectWebhook = async () => {
    if (connecting || !hasBackend) return
    setConnecting(true)
    try {
      const res = await autopilotService.connectWebhook(project.id)
      if (res?.autopilot) setConfig(res.autopilot)
      toast('GitHub webhook connected', 'success', res?.message || 'Tusk now reacts to every push automatically.')
    } catch (err) {
      toast('Webhook setup needs attention', 'error', err.message)
    } finally {
      setConnecting(false)
    }
  }

  const copyText = async (value, label) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      toast(`${label} copied`, 'success')
    } catch {
      toast('Copy failed', 'error')
    }
  }

  if (!hasBackend) {
    return (
      <EmptyState
        icon={Zap}
        title="Sign in to use Autopilot"
        description="Autopilot runs on the Tusk backend to watch pushes, send weekly digests, and alert you about overdue tasks."
      />
    )
  }

  return (
    <div className="stack">
      <section className="card">
        {!hasRepo ? (
          <EmptyState
            icon={Zap}
            title="Link a GitHub repository for Push Autopilot"
            description={`Connect a repo to ${project.name} so pushes automatically check off tasks and draft updates. (Scheduled Digests & Watchdogs below still work without GitHub!)`}
            action={
              <Button variant="primary" icon={Plug} onClick={() => navigate(`/projects/${project.id}/github`)}>
                Link GitHub repo
              </Button>
            }
            compact
          />
        ) : (
          <>
            <div className="section-bar" style={{ marginBottom: 8 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 className="card__title" style={{ margin: 0 }}>GitHub-to-Client Autopilot</h2>
                  <Badge tone={config?.enabled ? 'green' : 'gray'} dot>
                    {config?.enabled ? 'Active' : 'Paused'}
                  </Badge>
                  {config?.webhookId ? (
                    <Badge tone="blue">Webhook connected</Badge>
                  ) : config?.enabled && config?.isLocalWebhookUrl ? (
                    <Badge tone="blue">Auto-watching every 60s</Badge>
                  ) : null}
                </div>
                <p className="card__desc" style={{ marginTop: 4 }}>
                  Push code to <span className="mono">{config?.repoSlug || project.repo?.name}</span> and let Tusk check off tasks, complete milestones, and prepare your client update automatically.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button variant="primary" icon={Play} onClick={handleRunNow} disabled={running || loading}>
                  {running ? 'Running…' : 'Run on latest push now'}
                </Button>
                {!config?.isLocalWebhookUrl ? (
                  <Button variant="secondary" icon={Plug} onClick={handleConnectWebhook} disabled={connecting || loading}>
                    {connecting ? 'Connecting…' : config?.webhookId ? 'Reconnect webhook' : 'Connect webhook'}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="stack" style={{ gap: 12, marginTop: 10 }}>
              <Switch
                checked={Boolean(config?.enabled)}
                disabled={saving || loading}
                onChange={(checked) => patchConfig({ enabled: checked }, checked ? 'Autopilot turned on' : 'Autopilot paused')}
                label="Enable GitHub Autopilot"
                description={
                  config?.isLocalWebhookUrl
                    ? 'Automatically watches GitHub for new pushes every 60 seconds while running locally.'
                    : 'Runs automatically whenever GitHub notifies Tusk of a push or merged PR.'
                }
              />

              <Switch
                checked={config?.autoCompleteTasks !== false}
                disabled={saving || loading}
                onChange={(checked) => patchConfig({ autoCompleteTasks: checked })}
                label="Auto-complete matching open tasks"
                description="Marks open tasks as Completed when your commits or changed files clearly finish them."
              />

              <Switch
                checked={config?.autoCompleteMilestones !== false}
                disabled={saving || loading}
                onChange={(checked) => patchConfig({ autoCompleteMilestones: checked })}
                label="Auto-complete milestones when all tasks finish"
                description="Checks off a milestone (and notifies your client) once every task under it is done."
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 }}>
                <div>
                  <p className="switch-row__label" style={{ margin: 0 }}>Client progress update</p>
                  <p className="switch-row__desc" style={{ margin: '2px 0 0' }}>
                    Choose whether Autopilot skips, saves a draft, or publishes &amp; emails the client.
                  </p>
                </div>
                <Segmented
                  label="Client update mode"
                  value={config?.clientUpdateMode || 'draft'}
                  onChange={(mode) => patchConfig({ clientUpdateMode: mode })}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'draft', label: 'Save draft' },
                    { value: 'publish', label: 'Auto-publish' },
                  ]}
                />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  patchConfig({ branch: branchInput.trim() }, 'Branch filter saved')
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', paddingTop: 6 }}
              >
                <div className="field" style={{ flex: 1, minWidth: 200, margin: 0 }}>
                  <label className="field__label" htmlFor="autopilot-branch">
                    <GitBranch size={12} aria-hidden="true" /> Watch branch (optional)
                  </label>
                  <input
                    id="autopilot-branch"
                    className="input input--mono"
                    value={branchInput}
                    onChange={(e) => setBranchInput(e.target.value)}
                    placeholder="main (leave blank for any branch)"
                  />
                </div>
                <Button variant="secondary" type="submit" disabled={saving || loading}>
                  Save branch
                </Button>
              </form>
            </div>

            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="link-btn"
                onClick={() => setShowWebhookDetails((v) => !v)}
              >
                {showWebhookDetails ? 'Hide webhook setup details' : 'Show webhook URL & secret (for live GitHub webhooks)'}
              </button>

              {showWebhookDetails && config ? (
                <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                  {config.isLocalWebhookUrl ? (
                    <p className="card__desc" style={{ margin: 0 }}>
                      You are running locally (<span className="mono">{config.webhookUrl}</span>). GitHub can only send automatic webhooks to a public HTTPS URL (set <span className="mono">PUBLIC_API_URL</span> in <span className="mono">backend/.env</span>). Locally, Autopilot auto-checks every 60s when ON.
                    </p>
                  ) : null}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="muted" style={{ fontSize: 12, minWidth: 96 }}>Webhook URL:</span>
                    <code className="mono" style={{ fontSize: 12, wordBreak: 'break-all', flex: 1 }}>{config.webhookUrl}</code>
                    <Button variant="ghost" size="sm" icon={Copy} onClick={() => copyText(config.webhookUrl, 'Webhook URL')}>
                      Copy
                    </Button>
                  </div>
                  {config.webhookSecret ? (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="muted" style={{ fontSize: 12, minWidth: 96 }}>Secret:</span>
                      <code className="mono" style={{ fontSize: 12, wordBreak: 'break-all', flex: 1 }}>{config.webhookSecret}</code>
                      <Button variant="ghost" size="sm" icon={Copy} onClick={() => copyText(config.webhookSecret, 'Webhook secret')}>
                        Copy
                      </Button>
                    </div>
                  ) : (
                    <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                      Turn on Autopilot or save a setting once to generate your project webhook secret.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </>
        )}
      </section>

      <section className="card">
        <div className="section-bar" style={{ marginBottom: 8 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="card__title" style={{ margin: 0 }}>Scheduled Digests &amp; Watchdogs</h2>
              {config?.weeklyDigestEnabled ? <Badge tone="blue" dot>Weekly digest on</Badge> : null}
              {config?.overdueAlertsEnabled !== false || (config?.staleUpdateDays ?? 7) > 0 ? (
                <Badge tone="green">Watchdogs active</Badge>
              ) : null}
            </div>
            <p className="card__desc" style={{ marginTop: 4 }}>
              Automatically recap the week for your client and catch overdue tasks or quiet projects before clients have to ask.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="primary" icon={CalendarClock} onClick={handleRunDigest} disabled={digestBusy || loading}>
              {digestBusy ? 'Generating…' : 'Generate digest now'}
            </Button>
            <Button variant="secondary" icon={ShieldAlert} onClick={handleRunWatchdogs} disabled={watchdogBusy || loading}>
              {watchdogBusy ? 'Checking…' : 'Check watchdogs now'}
            </Button>
          </div>
        </div>

        <div className="stack" style={{ gap: 12, marginTop: 10 }}>
          <Switch
            checked={Boolean(config?.weeklyDigestEnabled)}
            disabled={saving || loading}
            onChange={(checked) =>
              patchConfig({ weeklyDigestEnabled: checked }, checked ? 'Weekly digest enabled' : 'Weekly digest paused')
            }
            label="Automatic weekly client digest"
            description="Summarizes tasks completed this week, active work, and recent commits into a client-friendly recap."
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="switch-row__desc" style={{ margin: 0 }}>Send every</span>
              <Select
                aria-label="Weekly digest day"
                value={String(config?.weeklyDigestDay ?? 5)}
                onChange={(val) => patchConfig({ weeklyDigestDay: Number(val) }, 'Digest day updated')}
                options={DAYS}
                disabled={saving || loading}
              />
            </div>
            <Segmented
              label="Weekly digest delivery"
              value={config?.weeklyDigestMode || 'draft'}
              onChange={(mode) => patchConfig({ weeklyDigestMode: mode })}
              options={[
                { value: 'draft', label: 'Save draft' },
                { value: 'publish', label: 'Auto-publish & email' },
              ]}
            />
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }} className="stack">
            <Switch
              checked={config?.overdueAlertsEnabled !== false}
              disabled={saving || loading}
              onChange={(checked) => patchConfig({ overdueAlertsEnabled: checked })}
              label="Daily overdue task alerts"
              description="Sends an in-app alert and email when open tasks pass their due date (at most once per day)."
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <p className="switch-row__label" style={{ margin: 0 }}>Stale client update reminder</p>
                <p className="switch-row__desc" style={{ margin: '2px 0 0' }}>
                  Nudges you when your client hasn’t received a published update for a while.
                </p>
              </div>
              <Select
                aria-label="Stale client update threshold"
                value={String(config?.staleUpdateDays ?? 7)}
                onChange={(val) => patchConfig({ staleUpdateDays: Number(val) }, 'Stale reminder updated')}
                options={STALE_OPTIONS}
                disabled={saving || loading}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card card--flush">
        <div className="gh-toolbar gh-toolbar--inner">
          <div>
            <h3 className="card__title" style={{ margin: 0 }}>Recent Autopilot runs</h3>
            <p className="card__desc" style={{ margin: '2px 0 0' }}>Every push, weekly digest, and watchdog check Tusk ran.</p>
          </div>
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} disabled={loading}>
            Refresh
          </Button>
        </div>

        {runs.length === 0 ? (
          <EmptyState
            icon={Zap}
            title={loading ? 'Loading Autopilot history…' : 'No Autopilot runs yet'}
            description="Try “Run on latest push now”, “Generate digest now”, or “Check watchdogs now” above."
            compact
          />
        ) : (
          <ul className="gh-list">
            {runs.map((run) => {
              const runId = run._id || run.id
              const tone = run.status === 'completed' ? 'green' : run.status === 'failed' ? 'red' : 'gray'
              const evBadge = eventBadge(run.event)
              return (
                <li className="gh-row gh-row--stack" key={runId}>
                  <span className="gh-row__icon">
                    <RunIcon event={run.event} />
                  </span>
                  <span className="gh-row__body">
                    <span className="gh-row__title">{run.summary || run.commitMessage || 'Autopilot run'}</span>
                    <span className="gh-row__meta">
                      {run.commitSha ? <><span className="mono">{run.commitSha}</span> · </> : null}
                      {run.branch ? <>{run.branch} · </> : null}
                      {run.author ? <>{run.author} · </> : null}
                      {triggerLabel(run.trigger)}
                    </span>
                    <span className="gh-row__labels" style={{ marginTop: 6 }}>
                      {(run.tasksCompleted || []).map((t) => (
                        <Badge key={`${runId}-t-${t.taskId || t.title}`} tone="green">
                          <CheckCircle2 size={11} aria-hidden="true" /> {t.title}
                        </Badge>
                      ))}
                      {(run.milestonesCompleted || []).map((m) => (
                        <Badge key={`${runId}-m-${m.milestoneId || m.label}`} tone="blue">
                          Milestone: {m.label}
                        </Badge>
                      ))}
                      {run.updateId ? (
                        <button
                          type="button"
                          className="link-btn"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}
                          onClick={() => navigate(`/updates/${run.updateId}/edit`)}
                        >
                          <FileText size={12} aria-hidden="true" />
                          {run.updateStatus === 'Published' ? 'View published update' : 'Review draft update'}
                        </button>
                      ) : null}
                    </span>
                  </span>
                  <span className="gh-row__badges">
                    {evBadge ? <Badge tone={evBadge.tone}>{evBadge.label}</Badge> : null}
                    {run.aiUsed ? <Badge tone="purple"><Sparkles size={10} aria-hidden="true" /> AI</Badge> : null}
                    <Badge tone={tone}>{run.status}</Badge>
                  </span>
                  <span className="gh-row__time">{formatTime(run.createdAt)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

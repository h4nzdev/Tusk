import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Copy,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  Play,
  Plug,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { autopilotService, getAuthToken } from '../services'
import { Badge, Button, EmptyState, Segmented, Switch } from './ui'

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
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
  const [connecting, setConnecting] = useState(false)
  const [showWebhookDetails, setShowWebhookDetails] = useState(false)

  const hasBackend = Boolean(getAuthToken())
  const hasRepo = Boolean(project?.repo?.connected && project?.repo?.name)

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
      setRuns((current) => [detail.run, ...current.filter((r) => (r._id || r.id) !== (detail.run._id || detail.run.id))].slice(0, 20))
    }
    window.addEventListener('tusk:autopilot-run', onRun)
    return () => window.removeEventListener('tusk:autopilot-run', onRun)
  }, [project?.id])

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
        setRuns((current) => [res.run, ...current.filter((r) => (r._id || r.id) !== (res.run._id || res.run.id))].slice(0, 20))
        toast('Autopilot finished', 'success', res.run.summary)
      }
    } catch (err) {
      toast('Autopilot run failed', 'error', err.message)
    } finally {
      setRunning(false)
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
        title="Sign in to use GitHub Autopilot"
        description="Autopilot runs on the Tusk backend to watch pushes, complete tasks, and draft client updates."
      />
    )
  }

  if (!hasRepo) {
    return (
      <EmptyState
        icon={Zap}
        title="Link a GitHub repository first"
        description={`Connect a repo to ${project.name} so Autopilot can turn your code pushes into completed tasks and client updates.`}
        action={
          <Button variant="primary" icon={Plug} onClick={() => navigate(`/projects/${project.id}/github`)}>
            Link GitHub repo
          </Button>
        }
      />
    )
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="section-bar" style={{ marginBottom: 8 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="card__title" style={{ margin: 0 }}>GitHub-to-Client Autopilot</h2>
              <Badge tone={config?.enabled ? 'green' : 'gray'} dot>
                {config?.enabled ? 'Active' : 'Paused'}
              </Badge>
              {config?.webhookId ? <Badge tone="blue">Webhook connected</Badge> : null}
            </div>
            <p className="card__desc" style={{ marginTop: 4 }}>
              Push code to <span className="mono">{config?.repoSlug || project.repo?.name}</span> and let Tusk check off tasks, complete milestones, and prepare your client update automatically.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="primary" icon={Play} onClick={handleRunNow} disabled={running || loading}>
              {running ? 'Running…' : 'Run on latest push now'}
            </Button>
            <Button variant="secondary" icon={Plug} onClick={handleConnectWebhook} disabled={connecting || loading}>
              {connecting ? 'Connecting…' : config?.webhookId ? 'Reconnect webhook' : 'Connect webhook'}
            </Button>
          </div>
        </div>

        <div className="stack" style={{ gap: 12, marginTop: 10 }}>
          <Switch
            checked={Boolean(config?.enabled)}
            disabled={saving || loading}
            onChange={(checked) => patchConfig({ enabled: checked }, checked ? 'Autopilot turned on' : 'Autopilot paused')}
            label="Enable automatic push webhook handling"
            description="When GitHub notifies Tusk of a push or merged PR, run Autopilot automatically."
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
                  You are running locally (<span className="mono">{config.webhookUrl}</span>). GitHub can only send automatic webhooks to a public HTTPS URL (set <span className="mono">PUBLIC_API_URL</span> in <span className="mono">backend/.env</span>). Locally, click <strong>Run on latest push now</strong> anytime!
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
      </section>

      <section className="card card--flush">
        <div className="gh-toolbar gh-toolbar--inner">
          <div>
            <h3 className="card__title" style={{ margin: 0 }}>Recent Autopilot runs</h3>
            <p className="card__desc" style={{ margin: '2px 0 0' }}>Every push Tusk processed for this project.</p>
          </div>
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} disabled={loading}>
            Refresh
          </Button>
        </div>

        {runs.length === 0 ? (
          <EmptyState
            icon={Zap}
            title={loading ? 'Loading Autopilot history…' : 'No Autopilot runs yet'}
            description="Click “Run on latest push now” above to test Autopilot on your newest GitHub commit."
            compact
          />
        ) : (
          <ul className="gh-list">
            {runs.map((run) => {
              const runId = run._id || run.id
              const tone = run.status === 'completed' ? 'green' : run.status === 'failed' ? 'red' : 'gray'
              return (
                <li className="gh-row gh-row--stack" key={runId}>
                  <span className="gh-row__icon">
                    <GitCommitHorizontal size={15} aria-hidden="true" />
                  </span>
                  <span className="gh-row__body">
                    <span className="gh-row__title">{run.summary || run.commitMessage || 'Autopilot run'}</span>
                    <span className="gh-row__meta">
                      {run.commitSha ? <><span className="mono">{run.commitSha}</span> · </> : null}
                      {run.branch ? <>{run.branch} · </> : null}
                      {run.author || 'developer'} · {run.trigger === 'manual' ? 'Manual run' : 'Webhook'}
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

import { useState } from 'react'
import { Link2, Lock, RefreshCw, ShieldOff, Users, Eye, ExternalLink, Copy, Check, UserPlus, Trash2 } from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Badge, Button, Field, Modal, Select, Switch } from './ui'

const EXPIRY_OPTIONS = [
  { value: '7 days', label: '7 days' },
  { value: '14 days', label: '14 days' },
  { value: '30 days', label: '30 days' },
  { value: '90 days', label: '90 days' },
  { value: 'Never', label: 'Never' },
]

function randomCode(prefix) {
  return `${prefix}-${Math.floor(1000 + Math.random() * 8999)}`
}

export function SharePanel({ projectId }) {
  const { projects, sharing, session, setShareSettings, inviteCollaborator, removeCollaborator, toast } = useApp()
  const { navigate } = useRouter()
  const project = projects.find((item) => item.id === projectId)
  const settings = sharing[projectId] ?? {
    enabled: false,
    link: `https://share.tusk.local/s/${projectId}-preview`,
    passcode: false,
    passcodeValue: 'TS-0000',
    expires: '30 days',
    clientAccount: false,
    viewOnly: true,
    revoked: false,
  }
  const [copied, setCopied] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [passcodeDraft, setPasscodeDraft] = useState(settings.passcodeValue || '')
  const [inviteInput, setInviteInput] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [removingId, setRemovingId] = useState('')

  if (!project) return null

  const update = (patch) => setShareSettings(projectId, patch)
  const isOwner = !project.ownerId || !session?.id || project.ownerId === session.id
  const collaborators = Array.isArray(project.collaborators) ? project.collaborators : []
  const viewOnly = settings.viewOnly !== false

  const handleInviteDeveloper = async (event) => {
    event.preventDefault()
    if (!inviteInput.trim() || inviteBusy) return
    setInviteBusy(true)
    setInviteError('')
    const res = await inviteCollaborator(project.id, inviteInput)
    setInviteBusy(false)
    if (res?.error) {
      setInviteError(res.error)
      return
    }
    setInviteInput('')
  }

  const handleRemoveDeveloper = async (userId) => {
    if (removingId) return
    setRemovingId(userId)
    await removeCollaborator(project.id, userId)
    setRemovingId('')
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(settings.link)
      setCopied(true)
      toast('Preview link copied', 'success', 'This link does not grant real access.')
      setTimeout(() => setCopied(false), 2200)
    } catch {
      toast('Copy failed', 'error', 'Select the link and copy it manually.')
    }
  }

  const prefix = project.client
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="share">
      <div className="share__main">
        <section className="card">
          <div className="share__status">
            <div>
              <div className="share__status-head">
                <h2 className="card__title">Client link</h2>
                <Badge tone={settings.enabled && !settings.revoked ? 'green' : 'gray'} dot>
                  {settings.enabled && !settings.revoked ? 'Live' : 'Off'}
                </Badge>
              </div>
              <p className="card__desc">
                Share live progress with {project.client}. Toggle view-only access below to control whether the client can add milestones &amp; tasks.
              </p>
            </div>
            <Switch
              checked={settings.enabled && !settings.revoked}
              onChange={(value) => update({ enabled: value, revoked: value ? false : settings.revoked })}
              label={settings.enabled && !settings.revoked ? 'Sharing on' : 'Sharing off'}
            />
          </div>

          <div className={`share__link-block ${settings.enabled && !settings.revoked ? '' : 'is-disabled'}`}>
            <div className="copy-field">
              <Link2 size={15} aria-hidden="true" />
              <input
                value={settings.link}
                readOnly
                aria-label="Share link (mock)"
                onFocus={(event) => event.target.select()}
              />
              <button type="button" className="copy-field__btn" onClick={copyLink} disabled={!settings.enabled || settings.revoked}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="share__hint">
              <Lock size={12} aria-hidden="true" />
              Fake local address · no public route is created and the link is not secure until the backend exists.
            </p>
          </div>

          <div className="share__grid">
            <div className="setting-block">
              <Switch
                checked={settings.passcode}
                onChange={(value) => {
                  const nextCode = (passcodeDraft || settings.passcodeValue || '').trim().toUpperCase() || randomCode(prefix || 'TS')
                  setPasscodeDraft(nextCode)
                  update(value ? { passcode: true, passcodeValue: nextCode } : { passcode: false })
                }}
                label="Passcode protection"
                description="Require a code before the client can open the link."
              />
              {settings.passcode ? (
                <div className="passcode">
                  <Field label="Passcode" htmlFor="share-passcode">
                    <input
                      id="share-passcode"
                      className="input input--mono"
                      value={passcodeDraft || settings.passcodeValue || ''}
                      onChange={(event) => setPasscodeDraft(event.target.value.toUpperCase())}
                      onBlur={() => {
                        const clean = (passcodeDraft || '').trim().toUpperCase()
                        if (clean && clean !== settings.passcodeValue) {
                          update({ passcodeValue: clean })
                          toast('Share passcode saved', 'success', clean)
                        }
                      }}
                      maxLength={12}
                    />
                  </Field>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const clean = (passcodeDraft || settings.passcodeValue || '').trim().toUpperCase()
                      if (!clean) return
                      update({ passcode: true, passcodeValue: clean })
                      toast('Share passcode saved', 'success', clean)
                    }}
                  >
                    Save
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={RefreshCw}
                    onClick={() => {
                      const nextCode = randomCode(prefix || 'TS')
                      setPasscodeDraft(nextCode)
                      update({ passcode: true, passcodeValue: nextCode })
                      toast('New passcode generated', 'success', nextCode)
                    }}
                  >
                    Regenerate
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="setting-block">
              <Field label="Link expires" htmlFor="share-expiry" hint="Mock setting; nothing enforces the date yet.">
                <Select
                  id="share-expiry"
                  value={settings.expires}
                  onChange={(value) => update({ expires: value })}
                  options={EXPIRY_OPTIONS}
                />
              </Field>
            </div>

            <div className="setting-block">
              <Switch
                checked={settings.clientAccount}
                onChange={(value) => update({ clientAccount: value })}
                label="Require a client account"
                description="Off means anyone with the link can view (not enforced)."
              />
            </div>

            <div className="setting-block">
              <Switch
                checked={viewOnly}
                onChange={(value) => update({ viewOnly: value })}
                label="View-only access"
                description={
                  viewOnly
                    ? 'Clients can view progress, roadmap, updates, chat, and AI Q&A, but cannot add milestones or tasks.'
                    : 'Clients can add milestones, add tasks, and draft tasks with AI from the Client Portal.'
                }
              />
            </div>
          </div>

          <div className="share__actions">
            <Button variant="secondary" icon={Eye} onClick={() => navigate(`/client/${projectId}`)}>
              Preview client view
            </Button>
            {settings.revoked || !settings.enabled ? (
              <Button variant="primary" onClick={() => update({ enabled: true, revoked: false })}>Enable sharing</Button>
            ) : (
              <Button variant="ghost-danger" icon={ShieldOff} onClick={() => setConfirmRevoke(true)}>
                Revoke link
              </Button>
            )}
          </div>
        </section>

        <section className="card">
          <div className="share__status" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card__title">Developer invitations</h2>
              <p className="card__desc">
                Invite teammate developers by their Tusk <strong>@username</strong> or email so they can manage milestones, tasks, updates, and client chat on this project.
              </p>
            </div>
            <Badge tone="blue">{collaborators.length + 1} member{collaborators.length === 0 ? '' : 's'}</Badge>
          </div>

          {isOwner ? (
            <form onSubmit={handleInviteDeveloper} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 200 }}
                value={inviteInput}
                onChange={(event) => {
                  setInviteInput(event.target.value)
                  if (inviteError) setInviteError('')
                }}
                placeholder="@username or developer@email.com"
                aria-label="Developer username or email"
              />
              <Button variant="primary" type="submit" icon={UserPlus} disabled={inviteBusy || !inviteInput.trim()}>
                {inviteBusy ? 'Inviting…' : 'Invite developer'}
              </Button>
            </form>
          ) : (
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              Only the project owner can invite or remove developers.
            </p>
          )}

          {inviteError ? (
            <p className="field__error" role="alert" style={{ marginBottom: 12 }}>{inviteError}</p>
          ) : null}

          <ul className="visibility" aria-label="Project team members">
            <li>
              <Users size={14} aria-hidden="true" />
              <span style={{ flex: 1 }}>
                <strong>{project.owner?.name || session?.name || 'Project owner'}</strong>
                {project.owner?.username ? ` (@${project.owner.username})` : ''}
                {project.owner?.email ? ` · ${project.owner.email}` : ''}
              </span>
              <Badge tone="blue">Owner</Badge>
            </li>
            {collaborators.map((dev) => (
              <li key={dev.id}>
                <Users size={14} aria-hidden="true" />
                <span style={{ flex: 1 }}>
                  <strong>{dev.name}</strong>
                  {dev.username ? ` (@${dev.username})` : ''}
                  {dev.email ? ` · ${dev.email}` : ''}
                </span>
                <Badge tone="green">Developer</Badge>
                {isOwner ? (
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    icon={Trash2}
                    disabled={removingId === dev.id}
                    onClick={() => handleRemoveDeveloper(dev.id)}
                  >
                    {removingId === dev.id ? 'Removing…' : 'Remove'}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {collaborators.length === 0 ? (
            <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>
              No developers invited yet. Invited teammates receive an email alert and see this project in their workspace immediately.
            </p>
          ) : null}
        </section>

        <section className="card">
          <h2 className="card__title">What the client can see</h2>
          <p className="card__desc">The client portal deliberately hides internal notes and billing.</p>
          <ul className="visibility">
            {[
              ['Project overview, roadmap, and delivery status', true],
              ['Published updates only', true],
              ['Task progress summary counts', true],
              ['Live repository commits & pull requests', true],
              ['AI assistant scoped to shared content', true],
              ['Add milestones, tasks & AI task drafting', !viewOnly],
              ['Internal notes and blockers on private tasks', false],
              ['Settings, billing and team permissions', false],
              ['Draft updates and unpublished work', false],
            ].map(([label, visible]) => (
              <li key={label} className={visible ? '' : 'is-hidden'}>
                {visible ? <Check size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="share__side">
        <section className="card card--accent">
          <span className="share__side-icon"><Users size={18} aria-hidden="true" /></span>
          <h3 className="card__title">Shared with</h3>
          {project.shared && project.sharedWith ? (
            <>
              <p className="share__email">{project.sharedWith}</p>
              <p className="share__hint">View-only · last opened 2 days ago (mock)</p>
            </>
          ) : (
            <p className="share__hint">No client has been invited yet.</p>
          )}
          <div className="share__side-foot">
            <span className={`status-dot ${settings.enabled && !settings.revoked ? 'is-on' : ''}`} aria-hidden="true" />
            {settings.enabled && !settings.revoked ? 'Link active in demo' : 'Link inactive'}
          </div>
        </section>

        <section className="card">
          <h3 className="card__title">Expiry</h3>
          <p className="share__big">{settings.expires}</p>
          <p className="share__hint">
            {settings.expires === 'Never'
              ? 'The demo link would never expire. Set a date before sharing outside the team.'
              : `The demo link would stop working after ${settings.expires}.`}
          </p>
        </section>

        <section className="card">
          <h3 className="card__title">Preview route</h3>
          <button type="button" className="share__preview-link" onClick={() => navigate(`/client/${projectId}`)}>
            /client/{projectId}
            <ExternalLink size={13} aria-hidden="true" />
          </button>
          <p className="share__hint">Client view renders inside this app with the same mock data.</p>
        </section>
      </aside>

      <Modal
        open={confirmRevoke}
        onClose={() => setConfirmRevoke(false)}
        title="Revoke this share link?"
        description="In this demo the link stops working immediately. A real backend would invalidate the token."
        footer={
          <>
            <span className="modal__footer-spacer" />
            <Button variant="secondary" onClick={() => setConfirmRevoke(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                update({ enabled: false, revoked: true })
                setConfirmRevoke(false)
                toast('Share link revoked', 'neutral', 'Preview access disabled.')
              }}
            >
              Revoke link
            </Button>
          </>
        }
      >
        <p className="modal__text">
          {project.client} will lose access to the preview for <strong>{project.name}</strong>. You can create a new link at any time.
        </p>
      </Modal>
    </div>
  )
}

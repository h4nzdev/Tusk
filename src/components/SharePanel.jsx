import { useState } from 'react'
import { Link2, Lock, RefreshCw, ShieldOff, Users, Eye, ExternalLink, Copy, Check } from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Button, DemoTag, Field, Modal, Select, Switch } from './ui'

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
  const { projects, sharing, setShareSettings, toast } = useApp()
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

  if (!project) return null

  const update = (patch) => setShareSettings(projectId, patch)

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
                <DemoTag>Preview only</DemoTag>
              </div>
              <p className="card__desc">
                Share read-only progress with {project.client}. Access control is not implemented in this frontend demo.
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
                onChange={(value) => update({ passcode: value })}
                label="Passcode protection"
                description="Require a code before the client can view."
              />
              {settings.passcode ? (
                <div className="passcode">
                  <Field label="Passcode" htmlFor="share-passcode">
                    <input
                      id="share-passcode"
                      className="input input--mono"
                      value={settings.passcodeValue}
                      onChange={(event) => update({ passcodeValue: event.target.value.toUpperCase() })}
                      maxLength={12}
                    />
                  </Field>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={RefreshCw}
                    onClick={() => update({ passcodeValue: randomCode(prefix) })}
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
                checked
                onChange={() => {}}
                label="View-only access"
                description="Clients can never edit tasks or updates in this demo."
                disabled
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
          <h2 className="card__title">What the client can see</h2>
          <p className="card__desc">The preview deliberately hides internal work.</p>
          <ul className="visibility">
            {[
              ['Project overview and delivery status', true],
              ['Published updates only', true],
              ['Task progress summary counts', true],
              ['Repositories marked client-visible', true],
              ['AI assistant scoped to shared content', true],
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

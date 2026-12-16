import { useState } from 'react'
import {
  Bell,
  Bug,
  Check,
  KeyRound,
  Laptop,
  LogOut,
  Moon,
  Monitor,
  Palette,
  Plug,
  Save,
  Sun,
  UserRound,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Avatar, Badge, Button, DemoTag, Field, Select, Switch } from '../components/ui'

export function Settings() {
  const {
    profile,
    setProfile,
    preferences,
    setPreferences,
    theme,
    setTheme,
    projects,
    toast,
    logout,
    submitBugReport,
    hasPaidPlan,
  } = useApp()
  const { navigate } = useRouter()
  const [form, setForm] = useState(profile)
  const [bugSubject, setBugSubject] = useState('')
  const [bugDetails, setBugDetails] = useState('')

  const sendBugReport = async (event) => {
    event.preventDefault()
    const result = await submitBugReport({ subject: bugSubject, details: bugDetails })
    if (result?.error) {
      toast(result.error, 'error')
      return
    }
    setBugSubject('')
    setBugDetails('')
  }

  const saveProfile = (event) => {
    event.preventDefault()
    if (!form.name.trim() || !form.email.trim()) {
      toast('Profile needs a name and email', 'error')
      return
    }
    setProfile(form)
    toast('Profile saved', 'success', 'Changes are local to this session.')
  }

  return (
    <div className="page page--settings">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Workspace</p>
          <h1 className="page-title">Settings</h1>
          <p className="page-head__desc">
            Profile, appearance and notification preferences. UI-only for this stage.
          </p>
        </div>
        <div className="page-head__actions">
          <DemoTag>Not persisted to a server</DemoTag>
        </div>
      </header>

      <div className="settings-layout">
        <div className="settings-main">
          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Check size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Plan status</h2>
                <p className="card__desc">Your payment status for this account.</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
              {hasPaidPlan ? <Badge tone="green" dot>Paid</Badge> : <Badge tone="orange" dot>Not paid</Badge>}
              <span className="muted" style={{ fontSize: 12.5 }}>
                {hasPaidPlan ? 'Tusk Complete is active on this account.' : 'Pay to use the full app. You can still use Settings.'}
              </span>
              {!hasPaidPlan ? <Button variant="primary" size="sm" onClick={() => navigate('/upgrade')}>Pay now</Button> : null}
            </div>
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><UserRound size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Developer profile</h2>
                <p className="card__desc">Shown on updates the client can read.</p>
              </div>
            </div>
            <form className="form" onSubmit={saveProfile}>
              <div className="profile-row">
                <Avatar person={{ initials: (form.name||'Y').trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]).join('').toUpperCase()||'Y', tone: 'blue', name: form.name }} size={58} />
                <div>
                  <p className="profile-row__name">{form.name}</p>
                  <p className="muted">{profile.role}</p>
                  <Button variant="ghost" size="sm" disabled title="Avatar upload needs storage integration">
                    Change photo · Coming soon
                  </Button>
                </div>
              </div>
              <div className="form-grid">
                <Field label="Full name" htmlFor="profile-name">
                  <input
                    id="profile-name"
                    className="input"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                  />
                </Field>
                <Field label="Email" htmlFor="profile-email">
                  <input
                    id="profile-email"
                    type="email"
                    className="input"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                  />
                </Field>
                <Field label="Role" htmlFor="profile-role">
                  <Select
                    id="profile-role"
                    value={form.role}
                    onChange={(value) => setForm({ ...form, role: value })}
                    options={['Developer', 'Designer', 'Project Manager', 'Product Manager', 'Founder', 'Freelancer', 'Other']}
                  />
                </Field>
                <Field label="Location" htmlFor="profile-location">
                  <input
                    id="profile-location"
                    className="input"
                    value={form.location}
                    onChange={(event) => setForm({ ...form, location: event.target.value })}
                  />
                </Field>
              </div>
              <div className="settings-actions">
                <Button variant="primary" type="submit" icon={Save}>Save profile</Button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Palette size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Appearance</h2>
                <p className="card__desc">Match the system or pin a theme for this browser.</p>
              </div>
            </div>
            <div className="theme-picker" role="group" aria-label="Theme">
              {[
                { value: 'system', label: 'System', icon: Monitor },
                { value: 'light', label: 'Light', icon: Sun },
                { value: 'dark', label: 'Dark', icon: Moon },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`theme-option ${theme === option.value ? 'is-active' : ''}`}
                  onClick={() => {
                    setTheme(option.value)
                    toast(`Theme: ${option.label.toLowerCase()}`, 'neutral')
                  }}
                  aria-pressed={theme === option.value}
                >
                  <span className={`theme-option__preview theme-option__preview--${option.value}`} aria-hidden="true">
                    <span />
                    <span />
                  </span>
                  <span className="theme-option__label">
                    <option.icon size={14} aria-hidden="true" />
                    {option.label}
                    {theme === option.value ? <Check size={13} aria-hidden="true" /> : null}
                  </span>
                </button>
              ))}
            </div>
            <div className="settings-list">
              <Switch
                checked={preferences.compactSidebar}
                onChange={(value) => setPreferences({ ...preferences, compactSidebar: value })}
                label="Compact sidebar"
                description="Collapse navigation to icons. Use the chevron in the sidebar to toggle."
              />
            </div>
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Bug size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Report a bug</h2>
                <p className="card__desc">Tell us what went wrong. The developer sees your report in the Admin Panel.</p>
              </div>
            </div>
            <form className="form" onSubmit={sendBugReport}>
              <Field label="Subject" htmlFor="bug-subject" required>
                <input
                  id="bug-subject"
                  className="input"
                  value={bugSubject}
                  onChange={(event) => setBugSubject(event.target.value)}
                  placeholder="Example: Tasks page does not load"
                />
              </Field>
              <Field label="Details" htmlFor="bug-details" hint="Write what you did and what happened." required>
                <textarea
                  id="bug-details"
                  className="input input--textarea"
                  rows="4"
                  value={bugDetails}
                  onChange={(event) => setBugDetails(event.target.value)}
                  placeholder="I open the Tasks page and it stays blank. I tried to refresh the page."
                />
              </Field>
              <div className="settings-actions">
                <Button variant="primary" type="submit" icon={Bug}>Send report</Button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Bell size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Notifications</h2>
                <p className="card__desc">Preferences are stored locally and no email is sent.</p>
              </div>
            </div>
            <div className="settings-list">
              <Switch
                checked={preferences.taskAlerts}
                onChange={(value) => setPreferences({ ...preferences, taskAlerts: value })}
                label="Overdue task alerts"
                description="In-app badge when a task passes its due date."
              />
              <Switch
                checked={preferences.clientUpdates}
                onChange={(value) => setPreferences({ ...preferences, clientUpdates: value })}
                label="Client activity"
                description="Tell me when a client opens a shared project."
              />
              <Switch
                checked={preferences.emailDigest}
                onChange={(value) => setPreferences({ ...preferences, emailDigest: value })}
                label="Daily email digest"
                description="Requires an email service — not connected in this demo."
              />
              <Switch
                checked={preferences.weeklySummary}
                onChange={(value) => setPreferences({ ...preferences, weeklySummary: value })}
                label="Weekly summary draft"
                description="Draft an update from the week’s activity."
              />
            </div>
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><GithubIcon size={17} aria-hidden="true" /></span>
              <div>
                <h2 className="card__title">Connected repositories</h2>
                <p className="card__desc">Display-only repository records. GitHub is not connected.</p>
              </div>
            </div>
            <ul className="repo-list">
              {projects.map((project) => (
                <li key={project.id}>
                  <span className="repo-list__icon"><GithubIcon size={15} aria-hidden="true" /></span>
                  <span className="repo-list__body">
                    <span className="repo-list__name mono">{project.repo.name ?? 'No repository'}</span>
                    <span className="repo-list__meta">{project.name} · {project.repo.connected ? project.repo.branch : 'Not connected'}</span>
                  </span>
                  <Badge tone={project.repo.connected ? 'green' : 'gray'} dot>
                    {project.repo.connected ? 'Recorded' : 'None'}
                  </Badge>
                  <Button variant="ghost" size="sm" icon={Plug} disabled title="GitHub App integration is out of scope">
                    Manage
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="settings-side">
          <section className="card">
            <h2 className="card__title">Workspace</h2>
            <Field label="Timezone" htmlFor="workspace-timezone" hint="Used for due dates and update timestamps.">
              <Select
                id="workspace-timezone"
                value={profile.timezone}
                onChange={(value) => {
                  setProfile({ ...profile, timezone: value })
                  toast('Timezone updated', 'success', value)
                }}
                options={[
                  'Europe/Lisbon · GMT+0',
                  'Europe/London · GMT+0',
                  'Europe/Berlin · GMT+1',
                  'America/New_York · GMT−5',
                  'America/Los_Angeles · GMT−8',
                  'Asia/Singapore · GMT+8',
                ]}
              />
            </Field>
            <div className="settings-list">
              <Switch
                checked={preferences.weekStartsMonday}
                onChange={(value) => setPreferences({ ...preferences, weekStartsMonday: value })}
                label="Week starts on Monday"
              />
            </div>
          </section>

          <section className="card">
            <h2 className="card__title">Account</h2>
            <ul className="account-list">
              <li>
                <span><KeyRound size={14} aria-hidden="true" /> Password</span>
                <Button variant="ghost" size="sm" disabled title="Authentication is out of scope for this frontend">Coming soon</Button>
              </li>
              <li>
                <span><Laptop size={14} aria-hidden="true" /> Active sessions</span>
                <Badge tone="gray">1 · this browser</Badge>
              </li>
              <li>
                <span><GithubIcon size={14} aria-hidden="true" /> GitHub account</span>
                <Badge tone="gray">Not connected</Badge>
              </li>
            </ul>
            <Button
              variant="ghost-danger"
              icon={LogOut}
              onClick={() => {
                logout()
              }}
            >
              Sign out
            </Button>
          </section>

          <section className="card card--note">
            <h2 className="card__title">Demo notes</h2>
            <p className="card__desc">
              Profile and preference changes persist for this session only. None of these settings affect a backend account.
            </p>
            <Button variant="ghost" onClick={() => navigate('/overview')}>Back to overview</Button>
          </section>
        </aside>
      </div>
    </div>
  )
}

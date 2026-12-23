import { useRef, useState } from 'react'
import {
  Bell,
  Bug,
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Moon,
  Monitor,
  Palette,
  Plug,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { authService, dataService, getAuthToken } from '../services'
import { Avatar, Badge, Button, ConfirmModal, Field, Modal, PinPad, Select, Switch, TabBar } from '../components/ui'

const SETTINGS_TABS = [
  { id: 'general', label: 'General', icon: UserRound },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'ai', label: 'AI & GitHub', icon: Sparkles },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'support', label: 'Report a bug', icon: Bug },
]

export function Settings() {
  const {
    session,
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
    aiUsage,
    setAiUsage,
    aiModules,
    updateAiModules,
    mailStatus,
    saveUsername,
    savePasscode,
    removePasscode,
    refreshWorkspace,
  } = useApp()
  const { navigate, query, setQuery } = useRouter()
  const activeTab = SETTINGS_TABS.some((t) => t.id === query?.tab) ? query.tab : 'general'
  const setActiveTab = (id) => setQuery({ tab: id })
  const [form, setForm] = useState(profile)
  const [usernameInput, setUsernameInput] = useState(() => session?.username || '')
  const [usernameBusy, setUsernameBusy] = useState(false)
  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [pinDraft, setPinDraft] = useState('')
  const [pinFirst, setPinFirst] = useState('')
  const [pinStep, setPinStep] = useState('create')
  const [pinError, setPinError] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const [bugSubject, setBugSubject] = useState('')
  const [bugDetails, setBugDetails] = useState('')
  const [groqInput, setGroqInput] = useState('')
  const [showGroq, setShowGroq] = useState(false)
  const [groqBusy, setGroqBusy] = useState(false)
  const [hasGroqKey, setHasGroqKey] = useState(() => Boolean(session?.groqKeyConfigured))
  const [devEmailAlerts, setDevEmailAlerts] = useState(() => session?.emailNotifications !== false)
  const [mailBusy, setMailBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [importMode, setImportMode] = useState('merge')
  const [pendingImport, setPendingImport] = useState(null)
  const importInputRef = useRef(null)

  const handleExportData = async () => {
    if (exportBusy) return
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'Data export requires a backend session.')
      return
    }
    setExportBusy(true)
    try {
      const payload = await dataService.exportWorkspace()
      const date = new Date().toISOString().slice(0, 10)
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `tusk-export-${date}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast('Workspace exported', 'success', `Downloaded tusk-export-${date}.json`)
    } catch (err) {
      toast('Export failed', 'error', err.message)
    } finally {
      setExportBusy(false)
    }
  }

  const runImport = async (payload, mode) => {
    setImportBusy(true)
    try {
      const res = await dataService.importWorkspace(payload, mode)
      await refreshWorkspace()
      const counts = res?.imported || {}
      toast(
        'Workspace imported',
        'success',
        `${counts.projects || 0} projects, ${counts.tasks || 0} tasks, ${counts.updates || 0} updates, ${counts.messages || 0} messages.`,
      )
    } catch (err) {
      toast('Import failed', 'error', err.message)
    } finally {
      setImportBusy(false)
      setPendingImport(null)
    }
  }

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'Data import requires a backend session.')
      return
    }
    let parsed
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      toast('Invalid JSON file', 'error', 'Select a valid Tusk export .json file.')
      return
    }
    if (importMode === 'replace') {
      setPendingImport({ payload: parsed, fileName: file.name })
      return
    }
    await runImport(parsed, 'merge')
  }

  const toggleDevEmailAlerts = async (enabled) => {
    setDevEmailAlerts(enabled)
    if (!getAuthToken()) return
    try {
      await authService.updateNotifications(enabled)
      toast(
        enabled ? 'Email notifications enabled' : 'Email notifications paused',
        'success',
        enabled ? `Client messages will be emailed to ${session?.email || profile?.email}.` : 'You will no longer receive email alerts.',
      )
    } catch (err) {
      setDevEmailAlerts(!enabled)
      toast('Could not update notification preference', 'error', err.message)
    }
  }

  const sendTestNotification = async () => {
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'Sending test emails requires a backend session.')
      return
    }
    setMailBusy(true)
    try {
      const res = await authService.sendTestEmail()
      toast('Test email sent!', 'success', `Check ${res.to} (via ${res.provider}).`)
    } catch (err) {
      toast('Could not send test email', 'error', err.message)
    } finally {
      setMailBusy(false)
    }
  }

  const saveGroqApiKey = async (event) => {
    event.preventDefault()
    if (!getAuthToken()) {
      toast('Sign in first', 'error', 'Groq API key requires a backend session.')
      return
    }
    const clean = groqInput.trim()
    if (!clean.startsWith('gsk_') || clean.length < 20) {
      toast('Invalid Groq key', 'error', 'Groq API keys start with gsk_.')
      return
    }
    setGroqBusy(true)
    try {
      const res = await authService.saveGroqKey(clean)
      setHasGroqKey(true)
      if (res?.user?.aiUsage) setAiUsage(res.user.aiUsage)
      setGroqInput('')
      toast('Groq API key saved', 'success', 'Unlimited AI is now active using your own key.')
    } catch (err) {
      toast('Could not save key', 'error', err.message)
    } finally {
      setGroqBusy(false)
    }
  }

  const clearGroqApiKey = async () => {
    setGroqBusy(true)
    try {
      const res = await authService.removeGroqKey()
      setHasGroqKey(false)
      if (res?.user?.aiUsage) setAiUsage(res.user.aiUsage)
      toast('Groq API key removed', 'neutral', 'Reverted to 5 free daily AI requests.')
    } catch (err) {
      toast('Could not remove key', 'error', err.message)
    } finally {
      setGroqBusy(false)
    }
  }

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

  const saveProfile = async (event) => {
    event.preventDefault()
    if (!form.name.trim() || !form.email.trim()) {
      toast('Profile needs a name and email', 'error')
      return
    }
    setProfile(form)
    const cleanUser = usernameInput.trim().replace(/^@+/, '').toLowerCase()
    if (cleanUser && cleanUser !== (session?.username || '')) {
      setUsernameBusy(true)
      const res = await saveUsername(cleanUser)
      setUsernameBusy(false)
      if (res?.error) {
        toast('Could not save username', 'error', res.error)
        return
      }
      return
    }
    toast('Profile saved', 'success', 'Changes are local to this session.')
  }

  const handlePinSubmit = async () => {
    if (pinBusy || pinDraft.length < 4) return
    if (pinStep === 'create') {
      setPinFirst(pinDraft)
      setPinDraft('')
      setPinError('')
      setPinStep('confirm')
      return
    }
    if (pinDraft !== pinFirst) {
      setPinError('Passcodes do not match. Try again.')
      setPinDraft('')
      return
    }
    setPinBusy(true)
    setPinError('')
    const res = await savePasscode(pinDraft)
    setPinBusy(false)
    if (res?.error) {
      setPinError(res.error)
      return
    }
    setPinModalOpen(false)
  }

  return (
    <div className="page page--settings">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Workspace</p>
          <h1 className="page-title">Settings</h1>
          <p className="page-head__desc">
            Manage your profile, email alerts, Groq AI key, and workspace preferences.
          </p>
        </div>
      </header>

      <TabBar
        tabs={SETTINGS_TABS}
        value={activeTab}
        onChange={setActiveTab}
        label="Settings sections"
        layoutId="settings-tab"
      />

      <div className="settings-layout">
        <div className="settings-main">
          {activeTab === 'general' ? (
            <>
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
                <Field label="Username" htmlFor="profile-username" hint="Teammates invite you to projects with @username.">
                  <div className="input-with-icon">
                    <span style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: 'var(--text-tertiary)', fontSize: 13 }}>@</span>
                    <input
                      id="profile-username"
                      className="input input--mono"
                      style={{ paddingLeft: 26 }}
                      value={usernameInput}
                      onChange={(event) => setUsernameInput(event.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                      placeholder="your.username"
                      maxLength={24}
                    />
                  </div>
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
                <Button variant="primary" type="submit" icon={Save} disabled={usernameBusy}>
                  {usernameBusy ? 'Saving…' : 'Save profile'}
                </Button>
              </div>
            </form>
          </section>
            </>
          ) : null}

          {activeTab === 'appearance' ? (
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
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Workspace setup tour</p>
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>Replay the Tusk mascot walkthrough and feature tour anytime.</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={Sparkles}
                onClick={() => window.dispatchEvent(new CustomEvent('tusk:replay-tour'))}
              >
                Replay tour
              </Button>
            </div>
          </section>
          ) : null}

          {activeTab === 'support' ? (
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
          ) : null}

          {activeTab === 'notifications' ? (
          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Bell size={17} aria-hidden="true" /></span>
              <div style={{ flex: 1 }}>
                <h2 className="card__title">Email &amp; Notifications</h2>
                <p className="card__desc">
                  Emails you when a client sends a message, and emails your client when you publish updates, complete milestones, or send messages.
                </p>
              </div>
              <Badge tone={mailStatus?.configured ? 'green' : 'gray'} dot>
                {mailStatus?.configured ? `Email ready (${mailStatus.provider})` : 'Setup needed'}
              </Badge>
            </div>
            <div className="settings-list">
              <Switch
                checked={devEmailAlerts}
                onChange={toggleDevEmailAlerts}
                label="Developer email notifications"
                description={`Send email alerts to ${session?.email || profile?.email || 'your email'} when clients message you.`}
              />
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
                checked={preferences.weeklySummary}
                onChange={(value) => setPreferences({ ...preferences, weeklySummary: value })}
                label="Weekly summary draft"
                description="Draft an update from the week’s activity."
              />
            </div>
            <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" icon={Mail} onClick={sendTestNotification} disabled={mailBusy}>
                {mailBusy ? 'Sending…' : 'Send test email'}
              </Button>
              {!mailStatus?.configured ? (
                <span className="muted" style={{ fontSize: 12 }}>
                  Add <code>SMTP_USER</code> &amp; <code>SMTP_PASS</code> (Gmail App Password) or <code>RESEND_API_KEY</code> in <code>backend/.env</code>.
                </span>
              ) : null}
            </div>
          </section>
          ) : null}

          {activeTab === 'ai' ? (
            <>
          <section className="card">
            {(() => {
              const items = [
                {
                  key: 'chat',
                  label: 'Workspace AI Chat',
                  description: 'Ask questions about projects, tasks, milestones, and updates in your workspace.',
                },
                {
                  key: 'commitChecks',
                  label: 'Push & Commit Smart Checks',
                  description: 'Inspect pushed commit file diffs to suggest task completions and draft client updates (turn off to save prompt tokens).',
                },
                {
                  key: 'taskDrafting',
                  label: 'AI Task & Milestone Drafting',
                  description: 'Turn raw notes into structured tasks and generate milestone task lists from your codebase.',
                },
                {
                  key: 'repoAnalysis',
                  label: 'GitHub Codebase Analysis',
                  description: 'Read README, package.json, and key source files when importing a project.',
                },
                {
                  key: 'clientPortalAi',
                  label: 'Client Portal AI',
                  description: 'Allow clients on shared links to use AI Q&A and AI task drafting (uses your Groq quota).',
                },
              ]
              const activeCount = items.filter((i) => aiModules?.[i.key] !== false).length
              const allOn = activeCount === items.length
              return (
                <>
                  <div className="settings-head">
                    <span className="settings-head__icon"><Sparkles size={17} aria-hidden="true" /></span>
                    <div style={{ flex: 1 }}>
                      <h2 className="card__title">AI Modules &amp; Token Saver</h2>
                      <p className="card__desc">
                        Toggle individual AI modules off anytime so they never spend your daily Groq requests or tokens.
                      </p>
                    </div>
                    <Badge tone={activeCount > 0 ? 'green' : 'gray'} dot>
                      {activeCount} / {items.length} active
                    </Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const nextVal = !allOn
                        updateAiModules({
                          chat: nextVal,
                          commitChecks: nextVal,
                          taskDrafting: nextVal,
                          repoAnalysis: nextVal,
                          clientPortalAi: nextVal,
                        })
                        toast(nextVal ? 'All AI modules enabled' : 'All AI modules paused', 'neutral')
                      }}
                    >
                      {allOn ? 'Pause all AI' : 'Enable all AI'}
                    </Button>
                  </div>
                  <div className="settings-list">
                    {items.map((item) => (
                      <Switch
                        key={item.key}
                        checked={aiModules?.[item.key] !== false}
                        onChange={(value) => updateAiModules({ [item.key]: value })}
                        label={item.label}
                        description={item.description}
                      />
                    ))}
                  </div>
                </>
              )
            })()}
          </section>

          <section className="card">
            <div className="settings-head">
              <span className="settings-head__icon"><Sparkles size={17} aria-hidden="true" /></span>
              <div style={{ flex: 1 }}>
                <h2 className="card__title">AI / Groq API Key (BYOK)</h2>
                <p className="card__desc">
                  Tusk includes 5 free AI requests/day. Add your own free Groq key for unlimited code analysis, task drafting, and AI chat.
                </p>
              </div>
              <Badge tone={hasGroqKey ? 'green' : aiUsage?.remaining === 0 ? 'orange' : 'gray'} dot>
                {hasGroqKey
                  ? 'Using your key'
                  : aiUsage && !aiUsage.unlimited
                    ? `${aiUsage.remaining}/${aiUsage.limit} left today`
                    : '5 / day limit'}
              </Badge>
            </div>
            {aiUsage ? (
              <div className="ai-usage-meter" aria-label="Daily Groq AI usage">
                <div className="ai-usage-meter__row">
                  <span className="ai-usage-meter__label">
                    {aiUsage.unlimited
                      ? aiUsage.byok
                        ? 'Unlimited requests (your Groq API key)'
                        : 'Unlimited AI access'
                      : `${aiUsage.used} of ${aiUsage.limit} daily Groq requests used`}
                  </span>
                  <span className="ai-usage-meter__meta tabular">
                    {aiUsage.unlimited ? '∞' : `${aiUsage.remaining} left · resets daily UTC`}
                  </span>
                </div>
                {!aiUsage.unlimited ? (
                  <div className="ai-usage-meter__track" role="progressbar" aria-valuenow={aiUsage.used} aria-valuemin={0} aria-valuemax={aiUsage.limit}>
                    <div
                      className={`ai-usage-meter__fill ${aiUsage.remaining === 0 ? 'is-empty' : aiUsage.remaining <= 1 ? 'is-low' : ''}`}
                      style={{ width: `${Math.min(100, Math.round((aiUsage.used / aiUsage.limit) * 100))}%` }}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
            <form className="form" onSubmit={saveGroqApiKey}>
              <Field
                label="Groq API Key"
                htmlFor="settings-groq-key"
                hint={
                  <>
                    Encrypted at rest (AES-256-GCM). Get a free key at{' '}
                    <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="link-btn">
                      console.groq.com/keys
                    </a>
                    .
                  </>
                }
              >
                <div className="input-with-action">
                  <input
                    id="settings-groq-key"
                    className="input input--mono"
                    type={showGroq ? 'text' : 'password'}
                    value={groqInput}
                    onChange={(e) => setGroqInput(e.target.value)}
                    placeholder={hasGroqKey ? 'Saved (paste a new gsk_... key to replace)' : 'gsk_...'}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowGroq((v) => !v)}
                    aria-label={showGroq ? 'Hide API key' : 'Show API key'}
                  >
                    {showGroq ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  </button>
                </div>
              </Field>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button variant="primary" size="sm" type="submit" icon={Save} disabled={groqBusy || !groqInput.trim()}>
                  {groqBusy ? 'Saving…' : hasGroqKey ? 'Update key' : 'Save Groq key'}
                </Button>
                {hasGroqKey ? (
                  <Button variant="ghost-danger" size="sm" type="button" icon={Trash2} disabled={groqBusy} onClick={clearGroqApiKey}>
                    Remove key
                  </Button>
                ) : null}
              </div>
            </form>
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
            </>
          ) : null}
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
            <h2 className="card__title">Data backup</h2>
            <p className="card__desc">Export your owned projects, tasks, updates, and messages to a JSON file, or restore from one.</p>
            <Field label="Import mode" htmlFor="data-import-mode">
              <Select
                id="data-import-mode"
                value={importMode}
                onChange={setImportMode}
                options={[
                  { value: 'merge', label: 'Merge (keep existing)' },
                  { value: 'replace', label: 'Replace (overwrite owned)' },
                ]}
              />
            </Field>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              style={{ display: 'none' }}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" icon={Download} onClick={handleExportData} disabled={exportBusy || importBusy}>
                {exportBusy ? 'Exporting…' : 'Export JSON'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={Upload}
                onClick={() => importInputRef.current?.click()}
                disabled={exportBusy || importBusy}
              >
                {importBusy ? 'Importing…' : 'Import JSON'}
              </Button>
            </div>
          </section>

          <section className="card">
            <h2 className="card__title">Account</h2>
            <ul className="account-list">
              <li>
                <span><KeyRound size={14} aria-hidden="true" /> Login passcode (PIN)</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPinDraft('')
                    setPinFirst('')
                    setPinStep('create')
                    setPinError('')
                    setPinModalOpen(true)
                  }}
                >
                  {session?.passcodeEnabled ? 'Manage PIN' : 'Set PIN'}
                </Button>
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
        </aside>
      </div>

      <ConfirmModal
        open={Boolean(pendingImport)}
        onClose={() => { if (!importBusy) setPendingImport(null) }}
        onConfirm={() => { if (pendingImport) runImport(pendingImport.payload, 'replace') }}
        title="Replace existing workspace data?"
        description={`Importing "${pendingImport?.fileName || 'backup.json'}" in Replace mode will permanently delete your current owned projects, tasks, updates, and messages before restoring.`}
        confirmLabel={importBusy ? 'Importing…' : 'Replace & import'}
        confirmIcon={Upload}
      />

      <Modal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={
          pinStep === 'confirm'
            ? 'Confirm your passcode'
            : session?.passcodeEnabled
              ? 'Manage login passcode'
              : 'Set a login passcode'
        }
        description={
          pinStep === 'confirm'
            ? 'Re-enter the same PIN to confirm before saving.'
            : 'Tap the keypad or type 4 to 6 digits to protect your workspace after Google Sign-In.'
        }
        footer={
          <>
            {pinStep === 'confirm' ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={pinBusy}
                onClick={() => {
                  setPinStep('create')
                  setPinDraft('')
                  setPinFirst('')
                  setPinError('')
                }}
              >
                Back
              </Button>
            ) : session?.passcodeEnabled ? (
              <Button
                variant="ghost-danger"
                size="sm"
                disabled={pinBusy || pinDraft.length < 4}
                onClick={async () => {
                  setPinBusy(true)
                  setPinError('')
                  const res = await removePasscode(pinDraft)
                  setPinBusy(false)
                  if (res?.error) {
                    setPinError(res.error)
                    return
                  }
                  setPinModalOpen(false)
                }}
              >
                Remove PIN
              </Button>
            ) : null}
            <span className="modal__footer-spacer" />
            <Button variant="secondary" onClick={() => setPinModalOpen(false)} disabled={pinBusy}>Cancel</Button>
            <Button
              variant="primary"
              disabled={pinBusy || pinDraft.length < 4}
              onClick={handlePinSubmit}
            >
              {pinBusy ? 'Saving…' : pinStep === 'confirm' ? 'Confirm & save' : 'Continue'}
            </Button>
          </>
        }
      >
        <PinPad
          value={pinDraft}
          onChange={(val) => {
            setPinDraft(val)
            setPinError('')
          }}
          onSubmit={handlePinSubmit}
          disabled={pinBusy}
          error={pinError}
          hint={
            pinStep === 'confirm'
              ? 'Re-enter your 4–6 digit PIN to confirm.'
              : session?.passcodeEnabled
                ? 'Enter a new PIN to update, or your current PIN to remove.'
                : 'Enter 4 to 6 digits using the keypad or keyboard.'
          }
          label={pinStep === 'confirm' ? 'Confirm login passcode' : 'Manage login passcode'}
        />
      </Modal>
    </div>
  )
}

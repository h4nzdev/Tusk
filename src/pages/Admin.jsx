import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bug,
  Clock,
  CreditCard,
  Download,
  LayoutGrid,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { Badge, Button, ConfirmModal, DemoTag, Field, Select, Switch } from '../components/ui'
import { Brand } from '../components/Sidebar'
import { adminService, getAdminToken, setAdminToken } from '../services/adminService'
import '../styles/admin.css'

const ADMIN_SESSION_KEY = 'tusk-admin-session'
const ADMIN_EMAIL = 'admin@tusk.local'
const ADMIN_PASSWORD = 'admin123'

const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH')}`
const fmtDate = (value) => {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}
const initials = (name) => String(name || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?'
const statusTone = (status) => (status === 'paid' ? 'green' : status === 'pending' ? 'orange' : 'gray')
const bugTone = (status) => (status === 'open' ? 'red' : status === 'in review' ? 'orange' : status === 'fixed' ? 'green' : 'gray')
const byNewest = (field) => (a, b) => new Date(b[field] || 0) - new Date(a[field] || 0)

const PAYMONGO_KEY = 'tusk-paymongo-config'
const DEFAULT_PAYMONGO = { enabled: false, mode: 'test', publicKey: '', secretKey: '', webhookSecret: '' }
function readPaymongoConfig() {
  try {
    const raw = localStorage.getItem(PAYMONGO_KEY)
    return raw ? { ...DEFAULT_PAYMONGO, ...JSON.parse(raw) } : { ...DEFAULT_PAYMONGO }
  } catch {
    return { ...DEFAULT_PAYMONGO }
  }
}
function writePaymongoConfig(value) {
  try { localStorage.setItem(PAYMONGO_KEY, JSON.stringify(value)) } catch { /* ignore */ }
}

function readAdminSession() {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function AdminLogin({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { navigate } = useRouter()

  const submit = async (event) => {
    event.preventDefault()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) {
      setError('Enter admin email and password.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await adminService.login({ email: cleanEmail, password })
      setAdminToken(res.token)
      const session = {
        id: res.admin?.id || '',
        email: res.admin?.email || cleanEmail,
        name: res.admin?.name || 'Tusk Admin',
        signedInAt: new Date().toISOString(),
        live: true,
      }
      try { localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session)) } catch { /* ignore */ }
      onLogin(session)
    } catch (err) {
      setError(err.message || 'Wrong admin email or password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login__card">
        <div className="admin-login__brand">
          <span className="brand__mark" aria-hidden="true">
            <img src="/logo-256.webp" alt="" className="brand__logo" width="34" height="34" />
          </span>
          <p className="admin-login__name">Tusk Admin</p>
        </div>
        <p className="eyebrow">Admin only</p>
        <h1 className="admin-login__title">Admin sign in</h1>
        <p className="page-head__desc">Manage live MongoDB users, plans, and bug reports.</p>
        <div className="admin-banner" role="note">
          <ShieldCheck size={17} aria-hidden="true" />
          <p><strong>Dev admin account:</strong> {ADMIN_EMAIL} / {ADMIN_PASSWORD}</p>
        </div>
        <form className="form" onSubmit={submit}>
          <Field label="Admin email" htmlFor="admin-email" required>
            <input id="admin-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@tusk.local" />
          </Field>
          <Field label="Password" htmlFor="admin-password" required>
            <input id="admin-password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          </Field>
          {error ? <p className="admin-login__error" role="alert">{error}</p> : null}
          <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to Admin'}</Button>
        </form>
        <button type="button" className="admin-login__back" onClick={() => navigate('/welcome')}>Back to Tusk</button>
      </div>
    </div>
  )
}

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutGrid },
  { to: '/admin/transactions', label: 'Transactions', icon: CreditCard },
  { to: '/admin/bugs', label: 'Bug reports', icon: Bug },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/payments', label: 'Payment gateway', icon: CreditCard },
]

function isAdminActive(path, to) {
  if (to === '/admin') return path === '/admin' || path === '/admin/'
  return path === to || path.startsWith(`${to}/`)
}

function AdminSidebar({ path, navigate, onLogout }) {
  return (
    <aside className="admin-side" aria-label="Admin navigation">
      <div className="admin-side__top">
        <button type="button" className="sidebar__brand-btn" onClick={() => navigate('/admin')} aria-label="Admin home">
          <Brand />
        </button>
        <p className="admin-side__label">Admin area</p>
      </div>
      <nav className="admin-side__nav">
        {ADMIN_NAV.map((item) => {
          const active = isAdminActive(path, item.to)
          return (
            <button
              key={item.to}
              type="button"
              className={`admin-nav-item ${active ? 'is-active' : ''}`}
              onClick={() => navigate(item.to)}
              aria-current={active ? 'page' : undefined}
            >
              <item.icon size={17} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>
      <div className="admin-side__foot">
        <p className="admin-side__note">Separate from developer pages.</p>
        <button type="button" className="admin-nav-item" onClick={onLogout}>
          <LogOut size={17} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  )
}

function Stat({ icon: Icon, tone, value, label, note }) {
  return (
    <div className={`stat stat--${tone}`}>
      <div className="stat__top"><span className="stat__icon"><Icon size={16} aria-hidden="true" /></span></div>
      <p className="stat__value">{value}</p>
      <p className="stat__label">{label}</p>
      <p className="stat__note">{note}</p>
    </div>
  )
}

function TxRows({ list, emptyText, onStatus, onDelete }) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr><th>Ref</th><th>Buyer</th><th>Plan</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr><td colSpan="8"><p className="muted admin-empty">{emptyText}</p></td></tr>
          ) : list.map((p) => (
            <tr key={p.id}>
              <td className="admin-mono">{p.ref || '—'}</td>
              <td>
                <span className="admin-user">
                  <span className="avatar avatar--indigo" aria-hidden="true">{initials(p.name || p.email)}</span>
                  <span><b>{p.name || '—'}</b><span className="admin-sub">{p.email}</span>{p.demo ? <Badge tone="purple">Demo</Badge> : null}</span>
                </span>
              </td>
              <td>{p.plan || 'Tusk Complete'}</td>
              <td><b>{peso(p.amount)}</b></td>
              <td>{p.method || '—'}</td>
              <td>{fmtDate(p.purchasedAt)}</td>
              <td>
                <span className="admin-status">
                  <Badge tone={statusTone(p.status)} dot>{p.status || 'pending'}</Badge>
                  <Select aria-label={`Status for ${p.email}`} value={p.status || 'pending'} onChange={(value) => onStatus(p.id, value)}
                    options={[{ value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Pending' }, { value: 'refunded', label: 'Refunded' }]} />
                </span>
              </td>
              <td><button type="button" className="icon-btn admin-delete" onClick={() => onDelete(p)} aria-label={`Remove transaction for ${p.email}`} title="Remove"><Trash2 size={15} aria-hidden="true" /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function toDateTimeLocal(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '2026-12-31T23:59'
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function LaunchConfigCard({ toast }) {
  const [launchDate, setLaunchDate] = useState('2026-12-31T23:59')
  const [launchLabel, setLaunchLabel] = useState('Public launch')
  const [launchEnabled, setLaunchEnabled] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    adminService
      .getLaunchConfig()
      .then((res) => {
        if (cancelled || !res) return
        if (res.launchDate) setLaunchDate(toDateTimeLocal(res.launchDate))
        if (res.launchLabel) setLaunchLabel(res.launchLabel)
        setLaunchEnabled(res.launchEnabled !== false)
      })
      .catch(() => { /* keep defaults */ })
    return () => { cancelled = true }
  }, [])

  const save = async (event) => {
    event.preventDefault()
    const parsed = new Date(launchDate)
    if (Number.isNaN(parsed.getTime())) {
      toast('Invalid date', 'error', 'Pick a valid launch date and time.')
      return
    }
    setBusy(true)
    try {
      await adminService.updateLaunchConfig({
        launchDate: parsed.toISOString(),
        launchLabel: launchLabel.trim() || 'Public launch',
        launchEnabled,
      })
      toast('Launch countdown updated', 'success', 'Landing page timer now uses the new launch date.')
    } catch (err) {
      toast('Could not save launch config', 'error', err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card admin-card">
      <div className="admin-card__head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Clock size={16} aria-hidden="true" />
          <h2 className="card__title" style={{ margin: 0 }}>Landing page launch countdown</h2>
        </div>
        <Badge tone={launchEnabled ? 'green' : 'gray'} dot>
          {launchEnabled ? 'Visible on landing' : 'Hidden'}
        </Badge>
      </div>
      <form className="form" style={{ padding: '0 18px 18px' }} onSubmit={save}>
        <Switch
          checked={launchEnabled}
          onChange={setLaunchEnabled}
          label="Show launch countdown on landing page"
          description="Turn off to hide the countdown banner after launch."
        />
        <div className="form-grid">
          <Field label="Launch label" htmlFor="admin-launch-label">
            <input
              id="admin-launch-label"
              className="input"
              value={launchLabel}
              onChange={(e) => setLaunchLabel(e.target.value)}
              placeholder="Public launch"
              maxLength={60}
            />
          </Field>
          <Field label="Launch date & time" htmlFor="admin-launch-date">
            <input
              id="admin-launch-date"
              type="datetime-local"
              className="input"
              value={launchDate}
              onChange={(e) => setLaunchDate(e.target.value)}
            />
          </Field>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="primary" size="sm" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save launch timer'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={() => {
              setLaunchDate('2026-12-31T23:59')
              setLaunchLabel('Public launch')
              setLaunchEnabled(true)
            }}
          >
            Reset to Dec 31, 2026
          </Button>
        </div>
      </form>
    </section>
  )
}

function OverviewPage({ paid, other, bugs, users, revenue, openBugs, navigate, adminLog = [], toast }) {
  const recentTx = [...paid, ...other].sort(byNewest('purchasedAt')).slice(0, 5)
  const recentBugs = [...bugs].sort(byNewest('createdAt')).slice(0, 5)
  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Admin overview</p>
          <h1 className="page-title">Overview</h1>
          <p className="page-head__desc">Quick view of money, bug reports, and users.</p>
        </div>
      </header>
      <div className="stat-grid">
        <Stat icon={CreditCard} tone="green" value={paid.length} label="Paid transactions" note={`${peso(revenue)} received`} />
        <Stat icon={CreditCard} tone="orange" value={other.length} label="Other transactions" note="Pending or refunded" />
        <Stat icon={Bug} tone="purple" value={openBugs.length} label="Open bug reports" note={`${bugs.length} reports in total`} />
        <Stat icon={Users} tone="blue" value={users.length} label="Registered users" note="Stored in MongoDB" />
      </div>
      <LaunchConfigCard toast={toast} />
      <div className="admin-split">
        <section className="card card--flush admin-card">
          <div className="admin-card__head">
            <h2 className="card__title">Recent transactions</h2>
            <button type="button" className="admin-link-btn" onClick={() => navigate('/admin/transactions')}>See all</button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Buyer</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {recentTx.length === 0 ? <tr><td colSpan="4"><p className="muted admin-empty">No transactions yet.</p></td></tr> : recentTx.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.name || p.email}</b><span className="admin-sub">{p.email}</span></td>
                    <td>{peso(p.amount)}</td>
                    <td><Badge tone={statusTone(p.status)} dot>{p.status || 'pending'}</Badge></td>
                    <td>{fmtDate(p.purchasedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card card--flush admin-card">
          <div className="admin-card__head">
            <h2 className="card__title">Recent bug reports</h2>
            <button type="button" className="admin-link-btn" onClick={() => navigate('/admin/bugs')}>See all</button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Report</th><th>From</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {recentBugs.length === 0 ? <tr><td colSpan="4"><p className="muted admin-empty">No bug reports yet.</p></td></tr> : recentBugs.map((b) => (
                  <tr key={b.id}>
                    <td><b>{b.subject || '—'}</b></td>
                    <td>{b.name || b.email || '—'}</td>
                    <td><Badge tone={bugTone(b.status)} dot>{b.status || 'open'}</Badge></td>
                    <td>{fmtDate(b.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card card--flush admin-card">
        <div className="admin-card__head">
          <h2 className="card__title">Admin activity log</h2>
          <Badge tone="gray">{adminLog.length} items</Badge>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Action</th><th>Detail</th><th>Time</th></tr></thead>
            <tbody>
              {adminLog.length === 0 ? <tr><td colSpan="3"><p className="muted admin-empty">No admin actions yet.</p></td></tr> : adminLog.slice(0, 8).map((item) => (
                <tr key={item.id}>
                  <td><b>{item.action}</b></td>
                  <td>{item.detail || '—'}</td>
                  <td>{fmtDate(item.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function TransactionsPage({ paid, other, onStatus, onDelete, onExport }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('all')
  const term = query.trim().toLowerCase()
  const now = Date.now()
  const inDateRange = (value) => {
    if (dateFilter === 'all') return true
    const t = new Date(value || 0).getTime()
    if (Number.isNaN(t)) return false
    if (dateFilter === 'today') return new Date(t).toDateString() === new Date(now).toDateString()
    if (dateFilter === '7d') return now - t <= 7 * 86400000
    if (dateFilter === '30d') return now - t <= 30 * 86400000
    return true
  }
  const all = [...paid, ...other].sort(byNewest('purchasedAt'))
  const methods = ['all', ...Array.from(new Set(all.map((p) => p.method || 'Unknown')))]
  const match = (p) => !term || `${p.ref || ''} ${p.name || ''} ${p.email || ''} ${p.method || ''} ${p.plan || ''} ${p.status || ''}`.toLowerCase().includes(term)
  const list = all.filter((p) => match(p) && (filter === 'all' || p.status === filter) && (methodFilter === 'all' || (p.method || 'Unknown') === methodFilter) && inDateRange(p.purchasedAt))
  const paidShown = list.filter((p) => p.status === 'paid')
  const otherShown = list.filter((p) => p.status !== 'paid')
  const shownTotal = paidShown.reduce((s, p) => s + Number(p.amount || 0), 0)
  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Transactions</h1>
          <p className="page-head__desc">See paid and other transactions. Filter by status, method, or date.</p>
        </div>
        <div className="page-head__actions">
          <Button variant="secondary" size="sm" icon={Download} onClick={onExport}>Export CSV</Button>
        </div>
      </header>
      <div className="stat-grid">
        <Stat icon={CreditCard} tone="green" value={paidShown.length} label="Paid (shown)" note={`${peso(shownTotal)} total`} />
        <Stat icon={CreditCard} tone="orange" value={otherShown.filter((p) => p.status === 'pending').length} label="Pending (shown)" note="Need action" />
        <Stat icon={CreditCard} tone="blue" value={otherShown.filter((p) => p.status === 'refunded').length} label="Refunded (shown)" note="Money returned" />
      </div>
      <section className="card card--flush">
        <div className="admin-toolbar">
          <span className="admin-search"><Search size={15} aria-hidden="true" /><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ref, buyer, email, method…" aria-label="Search transactions" /></span>
          <Select id="tx-filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All status' }, { value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Pending' }, { value: 'refunded', label: 'Refunded' }]} />
          <Select id="tx-method" value={methodFilter} onChange={setMethodFilter} options={methods.map((m) => ({ value: m, label: m === 'all' ? 'All methods' : m }))} />
          <Select id="tx-date" value={dateFilter} onChange={setDateFilter} options={[{ value: 'all', label: 'All time' }, { value: 'today', label: 'Today' }, { value: '7d', label: 'Last 7 days' }, { value: '30d', label: 'Last 30 days' }]} />
        </div>
      </section>
      <section className="card card--flush admin-card">
        <div className="admin-card__head"><h2 className="card__title">Paid transactions</h2><Badge tone="green">{paidShown.length} shown</Badge></div>
        <TxRows list={paidShown} emptyText="No paid transactions match." onStatus={onStatus} onDelete={onDelete} />
      </section>
      <section className="card card--flush admin-card">
        <div className="admin-card__head"><h2 className="card__title">Other transactions</h2><Badge tone="orange">{otherShown.length} shown</Badge></div>
        <p className="card__desc">Pending and refunded transactions.</p>
        <TxRows list={otherShown} emptyText="No other transactions match." onStatus={onStatus} onDelete={onDelete} />
      </section>
    </>
  )
}

function BugsPage({ bugs, onStatus, onDelete, onUpdate }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const term = query.trim().toLowerCase()
  const list = [...bugs].sort(byNewest('createdAt')).filter((b) => {
    if (filter !== 'all' && b.status !== filter) return false
    if (!term) return true
    return `${b.name || ''} ${b.email || ''} ${b.subject || ''} ${b.details || ''} ${b.status || ''} ${b.priority || ''}`.toLowerCase().includes(term)
  })
  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Bug reports</h1>
          <p className="page-head__desc">Read problems from users, set priority, and update status.</p>
        </div>
      </header>
      <div className="stat-grid">
        <Stat icon={Bug} tone="orange" value={bugs.filter((b) => b.status === 'open').length} label="Open" note="Need to check" />
        <Stat icon={Bug} tone="blue" value={bugs.filter((b) => b.status === 'in review').length} label="In review" note="Being checked" />
        <Stat icon={Bug} tone="green" value={bugs.filter((b) => b.status === 'fixed').length} label="Fixed" note="Problem solved" />
        <Stat icon={Bug} tone="purple" value={bugs.length} label="Total reports" note="All reports" />
      </div>
      <section className="card card--flush">
        <div className="admin-toolbar">
          <span className="admin-search"><Search size={15} aria-hidden="true" /><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search subject, name, details…" aria-label="Search bug reports" /></span>
          <Select id="bug-filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All status' }, { value: 'open', label: 'Open' }, { value: 'in review', label: 'In review' }, { value: 'fixed', label: 'Fixed' }, { value: 'closed', label: 'Closed' }]} />
        </div>
      </section>
      <section className="card card--flush admin-card">
        <div className="admin-card__head"><h2 className="card__title">Reports</h2><Badge tone="red">{list.length} shown</Badge></div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Report</th><th>From</th><th>Details</th><th>Priority</th><th>Status</th><th>Admin note</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {list.length === 0 ? <tr><td colSpan="7"><p className="muted admin-empty">No bug reports match. Users can send one from Settings → Report a bug.</p></td></tr> : list.map((bug) => (
                <tr key={bug.id}>
                  <td><b>{bug.subject || '—'}</b><div className="admin-sub">{fmtDate(bug.createdAt)}</div>{bug.demo ? <span className="admin-inline-badge"><Badge tone="purple">Demo</Badge></span> : null}</td>
                  <td><span className="admin-user"><span className="avatar avatar--blue" aria-hidden="true">{initials(bug.name || bug.email)}</span><span><b>{bug.name || '—'}</b><span className="admin-sub">{bug.email || '—'}</span></span></span></td>
                  <td className="admin-detail">{bug.details || '—'}</td>
                  <td>
                    <Select aria-label={`Priority for ${bug.subject || 'bug report'}`} value={bug.priority || 'Medium'} onChange={(value) => onUpdate(bug.id, { priority: value })}
                      options={[{ value: 'Low', label: 'Low' }, { value: 'Medium', label: 'Medium' }, { value: 'High', label: 'High' }]} />
                  </td>
                  <td>
                    <span className="admin-status">
                      <Badge tone={bugTone(bug.status)} dot>{bug.status || 'open'}</Badge>
                      <Select aria-label={`Status for ${bug.subject || 'bug report'}`} value={bug.status || 'open'} onChange={(value) => onStatus(bug.id, value)}
                        options={[{ value: 'open', label: 'Open' }, { value: 'in review', label: 'In review' }, { value: 'fixed', label: 'Fixed' }, { value: 'closed', label: 'Closed' }]} />
                    </span>
                  </td>
                  <td><input className="input" value={bug.adminNote || ''} onChange={(e) => onUpdate(bug.id, { adminNote: e.target.value })} placeholder="Add note..." aria-label={`Admin note for ${bug.subject || 'bug report'}`} /></td>
                  <td><button type="button" className="icon-btn admin-delete" onClick={() => onDelete(bug)} aria-label="Remove bug report" title="Remove"><Trash2 size={15} aria-hidden="true" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function PaymentsPage() {
  const { toast } = useApp()
  const [config, setConfig] = useState(() => readPaymongoConfig())
  const [saved, setSaved] = useState(false)
  const [errors, setErrors] = useState([])

  const set = (key, value) => {
    setSaved(false)
    setErrors([])
    setConfig((current) => ({ ...current, [key]: value }))
  }

  const validate = (next) => {
    const list = []
    const pub = String(next.publicKey || '').trim()
    const sec = String(next.secretKey || '').trim()
    if (next.enabled && !pub) list.push('Public key is required when PayMongo is enabled.')
    if (next.enabled && !sec) list.push('Secret key is required when PayMongo is enabled.')
    if (pub && !/^pk_(test|live)_/i.test(pub)) list.push('Public key must start with pk_test_ or pk_live_.')
    if (sec && !/^sk_(test|live)_/i.test(sec)) list.push('Secret key must start with sk_test_ or sk_live_.')
    if (next.mode === 'live' && (pub.startsWith('pk_test_') || sec.startsWith('sk_test_'))) list.push('Live mode is on, but a test key is used.')
    if (next.mode === 'test' && (pub.startsWith('pk_live_') || sec.startsWith('sk_live_'))) list.push('Test mode is on, but a live key is used.')
    return list
  }

  const save = (event) => {
    event.preventDefault()
    const next = { ...config, publicKey: config.publicKey.trim(), secretKey: config.secretKey.trim(), webhookSecret: config.webhookSecret.trim() }
    const list = validate(next)
    if (list.length) { setErrors(list); return }
    writePaymongoConfig(next)
    setConfig(next)
    setSaved(true)
    toast('Payment gateway saved', 'success', 'PayMongo settings were saved in this browser.')
  }

  const testSetup = () => {
    const list = validate(config)
    if (list.length) { setErrors(list); toast('Test failed', 'error', 'Fix the setup first.'); return }
    if (!config.publicKey || !config.secretKey) { toast('Test failed', 'error', 'Add both keys first.'); return }
    setErrors([])
    toast('Test passed (mock)', 'success', `PayMongo ${config.mode} keys look valid.`)
  }

  const mask = (value) => {
    const clean = String(value || '')
    if (clean.length < 8) return clean
    return `${clean.slice(0, 6)}...${clean.slice(-4)}`
  }

  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Payment gateway</h1>
          <p className="page-head__desc">Configure PayMongo for payments. This demo saves settings in this browser only.</p>
        </div>
      </header>

      <div className="admin-banner" role="note">
        <ShieldCheck size={17} aria-hidden="true" />
        <p><strong>Demo setup.</strong> Real PayMongo checkout needs a server for secret keys and webhooks. Do not use real secret keys in this demo.</p>
      </div>

      {config.mode === 'live' ? (
        <div className="admin-banner" role="alert" style={{ borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.08)' }}>
          <ShieldCheck size={17} aria-hidden="true" />
          <p><strong>Live mode is on.</strong> Check your keys before you use this setup.</p>
        </div>
      ) : null}

      <div className="stat-grid">
        <Stat icon={CreditCard} tone={config.enabled ? 'green' : 'orange'} value={config.enabled ? 'On' : 'Off'} label="Gateway status" note={config.enabled ? 'PayMongo is selected' : 'PayMongo is off'} />
        <Stat icon={ShieldCheck} tone="blue" value={config.mode === 'live' ? 'Live' : 'Test'} label="Mode" note={config.mode === 'live' ? 'Live keys' : 'Test keys'} />
        <Stat icon={CreditCard} tone="purple" value={config.publicKey ? 'Set' : 'Missing'} label="Public key" note={config.publicKey ? mask(config.publicKey) : 'Not set'} />
      </div>

      <section className="card card--flush admin-card">
        <div className="admin-card__head">
          <h2 className="card__title">PayMongo configuration</h2>
          <Badge tone={config.enabled ? 'green' : 'gray'} dot>{config.enabled ? 'Enabled' : 'Disabled'}</Badge>
        </div>
        <form className="form" onSubmit={save} style={{ padding: 18, maxWidth: 760 }}>
          <Field label="Gateway" htmlFor="gateway-name">
            <input id="gateway-name" className="input" value="PayMongo" readOnly />
          </Field>

          <Field label="Enable PayMongo" htmlFor="paymongo-enabled" hint="When on, the app uses this PayMongo setup for the mock payment flow.">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <input id="paymongo-enabled" type="checkbox" checked={Boolean(config.enabled)} onChange={(e) => set('enabled', e.target.checked)} />
              Enable PayMongo
            </label>
          </Field>

          <Field label="Mode" htmlFor="paymongo-mode">
            <Select id="paymongo-mode" value={config.mode} onChange={(value) => set('mode', value)} options={[{ value: 'test', label: 'Test mode' }, { value: 'live', label: 'Live mode' }]} />
          </Field>

          <Field label="Public key" htmlFor="paymongo-public" hint="Starts with pk_test_ or pk_live_.">
            <input id="paymongo-public" className="input" value={config.publicKey} onChange={(e) => set('publicKey', e.target.value)} placeholder="pk_test_..." autoComplete="off" />
          </Field>

          <Field label="Secret key" htmlFor="paymongo-secret" hint="For demo only. Real secret keys must stay on a server.">
            <input id="paymongo-secret" className="input" type="password" value={config.secretKey} onChange={(e) => set('secretKey', e.target.value)} placeholder="sk_test_..." autoComplete="new-password" />
          </Field>

          <Field label="Webhook secret" htmlFor="paymongo-webhook" hint="Optional. Used by a server to check PayMongo events.">
            <input id="paymongo-webhook" className="input" type="password" value={config.webhookSecret} onChange={(e) => set('webhookSecret', e.target.value)} placeholder="whsec_..." autoComplete="new-password" />
          </Field>

          {errors.length > 0 ? (
            <div className="admin-banner" role="alert" style={{ borderColor: 'rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.06)' }}>
              <ShieldCheck size={17} aria-hidden="true" />
              <div>{errors.map((err) => <p key={err}>{err}</p>)}</div>
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Button variant="primary" type="submit">Save PayMongo settings</Button>
            <Button variant="secondary" type="button" onClick={testSetup}>Test setup (mock)</Button>
            {saved ? <span className="muted" style={{ fontSize: 12.5 }}>Saved.</span> : null}
          </div>
        </form>
      </section>
    </>
  )
}

function UsersPage({ users, purchases, currentAdminId, onDelete, onTogglePlan }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const paidEmails = new Set(purchases.filter((p) => p.status === 'paid').map((p) => String(p.email || '').toLowerCase()))
  const term = query.trim().toLowerCase()
  const isUserPaid = (a) => a.plan === 'paid' || paidEmails.has(String(a.email || '').toLowerCase())
  const paidCount = users.filter(isUserPaid).length
  const list = [...users].sort(byNewest('createdAt')).filter((a) => {
    const isBuyer = isUserPaid(a)
    if (filter === 'buyers' && !isBuyer) return false
    if (filter === 'free' && isBuyer) return false
    if (!term) return true
    return `${a.name || a.profile?.name || ''} ${a.username || ''} ${a.email || ''} ${a.role || a.profile?.role || ''}`.toLowerCase().includes(term)
  })
  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Users</h1>
          <p className="page-head__desc">Manage live MongoDB accounts, plans, and delete test users.</p>
        </div>
      </header>
      <div className="stat-grid">
        <Stat icon={Users} tone="blue" value={users.length} label="All users" note="Stored in MongoDB" />
        <Stat icon={CreditCard} tone="green" value={paidCount} label="Pro users" note="Paid plan" />
        <Stat icon={Users} tone="orange" value={Math.max(users.length - paidCount, 0)} label="Free users" note="Not paid yet" />
      </div>
      <section className="card card--flush">
        <div className="admin-toolbar">
          <span className="admin-search"><Search size={15} aria-hidden="true" /><input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, @username, email, role…" aria-label="Search users" /></span>
          <Select id="user-filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All users' }, { value: 'buyers', label: 'Pro users' }, { value: 'free', label: 'Free users' }]} />
        </div>
      </section>
      <section className="card card--flush admin-card">
        <div className="admin-card__head"><h2 className="card__title">Registered users</h2><Badge tone="gray">{list.length} shown</Badge></div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>User</th><th>Email</th><th>Role</th><th>Projects</th><th>Joined</th><th>Plan</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {list.length === 0 ? <tr><td colSpan="7"><p className="muted admin-empty">No users match.</p></td></tr> : list.map((account) => {
                const isBuyer = isUserPaid(account)
                const displayName = account.name || account.profile?.name || '—'
                const isSelf = Boolean(currentAdminId && account.id === currentAdminId)
                return (
                  <tr key={account.id || account.email}>
                    <td>
                      <span className="admin-user">
                        <span className="avatar avatar--blue" aria-hidden="true">{initials(displayName !== '—' ? displayName : account.email)}</span>
                        <span>
                          <b>{displayName}</b>
                          {account.username ? <span className="admin-sub mono">@{account.username}</span> : null}
                        </span>
                      </span>
                    </td>
                    <td className="admin-mono">{account.email}</td>
                    <td><Badge tone={account.role === 'admin' ? 'blue' : 'gray'}>{account.role || account.profile?.role || 'developer'}</Badge></td>
                    <td className="tabular">{account.projectCount ?? 0}</td>
                    <td>{fmtDate(account.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {isBuyer ? <Badge tone="green" dot>Tusk Complete</Badge> : <Badge tone="gray">Free</Badge>}
                        {!isSelf ? (
                          <button type="button" className="admin-link-btn" onClick={() => onTogglePlan(account, isBuyer ? 'free' : 'paid')}>
                            {isBuyer ? 'Set free' : 'Mark paid'}
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      {!isSelf ? (
                        <button type="button" className="icon-btn admin-delete" onClick={() => onDelete(account)} aria-label={`Delete ${account.email}`} title="Delete user">
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="muted" style={{ fontSize: 11.5 }}>You</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

export function Admin() {
  const {
    allAccounts = [],
    allPurchases = [],
    allBugReports = [],
    adminLog = [],
    refreshAdminData,
    markUserPaid,
    setPurchaseStatus,
    deletePurchase,
    deleteUserAccount,
    setBugReportStatus,
    updateBugReport,
    deleteBugReport,
    toast,
  } = useApp()
  const { path, segments, navigate } = useRouter()
  const [adminSession, setAdminSession] = useState(() => (getAdminToken() ? readAdminSession() : null))
  const [liveUsers, setLiveUsers] = useState([])
  const [livePurchases, setLivePurchases] = useState([])
  const [loadingLive, setLoadingLive] = useState(false)
  const [userToDelete, setUserToDelete] = useState(null)
  const [deletingUser, setDeletingUser] = useState(false)

  const loadLiveAdminData = useCallback(async () => {
    if (!getAdminToken()) return
    setLoadingLive(true)
    try {
      const [uRes, pRes] = await Promise.all([
        adminService.listUsers(),
        adminService.listPurchases().catch(() => ({ purchases: [] })),
      ])
      setLiveUsers(Array.isArray(uRes?.users) ? uRes.users : [])
      setLivePurchases(
        (Array.isArray(pRes?.purchases) ? pRes.purchases : []).map((p) => ({
          id: p._id || p.id,
          email: p.user?.email || '',
          name: p.user?.name || 'User',
          plan: 'Tusk Complete',
          amount: p.amount || 99,
          currency: p.currency || 'PHP',
          status: p.status || 'pending',
          method: p.method || 'Xendit',
          purchasedAt: p.createdAt,
        })),
      )
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setAdminToken('')
        try { localStorage.removeItem(ADMIN_SESSION_KEY) } catch { /* ignore */ }
        setAdminSession(null)
      } else {
        toast('Could not load admin data', 'error', err.message)
      }
    } finally {
      setLoadingLive(false)
    }
  }, [toast])

  useEffect(() => {
    if (adminSession?.email && getAdminToken()) {
      loadLiveAdminData()
    }
  }, [adminSession?.email, loadLiveAdminData])

  const usersList = liveUsers.length > 0 || adminSession?.live ? liveUsers : allAccounts
  const purchasesList = livePurchases.length > 0 || adminSession?.live ? livePurchases : allPurchases
  const paid = purchasesList.filter((p) => p.status === 'paid')
  const other = purchasesList.filter((p) => p.status !== 'paid')
  const revenue = paid.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const openBugs = allBugReports.filter((b) => b.status === 'open' || b.status === 'in review')

  const exportCsv = () => {
    const rows = [['Date', 'Buyer', 'Email', 'Plan', 'Amount (PHP)', 'Method', 'Status'], ...[...paid, ...other].map((p) => [p.purchasedAt || '', p.name || '', p.email || '', p.plan || '', p.amount || 0, p.method || '', p.status || ''])]
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'tusk-transactions.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const logoutAdmin = () => {
    setAdminToken('')
    try { localStorage.removeItem(ADMIN_SESSION_KEY) } catch { /* ignore */ }
    setAdminSession(null)
  }

  const confirmDeleteUser = async () => {
    if (!userToDelete || deletingUser) return
    setDeletingUser(true)
    try {
      if (userToDelete.id && getAdminToken()) {
        await adminService.deleteUser(userToDelete.id)
        setLiveUsers((current) => current.filter((u) => u.id !== userToDelete.id))
        toast('User deleted', 'success', `${userToDelete.email} and their workspace data were removed.`)
      } else {
        const result = deleteUserAccount(userToDelete.email)
        if (result?.error) toast(result.error, 'error')
      }
      setUserToDelete(null)
    } catch (err) {
      toast('Could not delete user', 'error', err.message)
    } finally {
      setDeletingUser(false)
    }
  }

  const handleTogglePlan = async (account, nextPlan) => {
    if (account.id && getAdminToken()) {
      try {
        const res = await adminService.setUserPlan(account.id, nextPlan)
        if (res?.user) {
          setLiveUsers((current) => current.map((u) => (u.id === account.id ? { ...u, plan: res.user.plan } : u)))
        }
        toast('Plan updated', 'success', `${account.email} is now on ${nextPlan === 'paid' ? 'Tusk Complete' : 'Free'}.`)
      } catch (err) {
        toast('Could not update plan', 'error', err.message)
      }
      return
    }
    const result = markUserPaid(account.email)
    if (result?.error) toast(result.error, 'error')
  }
  const removePurchase = (purchase) => { if (window.confirm(`Remove this transaction for ${purchase.email}?`)) deletePurchase(purchase.id) }
  const removeBug = (bug) => { if (window.confirm('Remove this bug report?')) deleteBugReport(bug.id) }

  if (!adminSession?.email) {
    return <AdminLogin onLogin={(session) => { setAdminSession(session); refreshAdminData() }} />
  }

  const section = segments[1] || ''
  let page = null
  if (!section) {
    page = <OverviewPage paid={paid} other={other} bugs={allBugReports} users={usersList} revenue={revenue} openBugs={openBugs} navigate={navigate} adminLog={adminLog} toast={toast} />
  } else if (section === 'transactions') {
    page = <TransactionsPage paid={paid} other={other} onStatus={setPurchaseStatus} onDelete={removePurchase} onExport={exportCsv} />
  } else if (section === 'bugs') {
    page = <BugsPage bugs={allBugReports} onStatus={setBugReportStatus} onDelete={removeBug} onUpdate={updateBugReport} />
  } else if (section === 'users') {
    page = (
      <UsersPage
        users={usersList}
        purchases={purchasesList}
        currentAdminId={adminSession.id}
        onDelete={(account) => setUserToDelete(account)}
        onTogglePlan={handleTogglePlan}
      />
    )
  } else if (section === 'payments') {
    page = <PaymentsPage />
  } else {
    page = <OverviewPage paid={paid} other={other} bugs={allBugReports} users={usersList} revenue={revenue} openBugs={openBugs} navigate={navigate} adminLog={adminLog} toast={toast} />
  }

  return (
    <div className="admin-shell">
      <AdminSidebar path={path} navigate={navigate} onLogout={logoutAdmin} />
      <div className="admin-shell__main">
        <div className="admin-shell__topbar">
          <div>
            <p className="admin-shell__eyebrow">Tusk Admin</p>
            <p className="admin-shell__signed">Signed in as {adminSession.email}</p>
          </div>
          <div className="admin-shell__top-actions">
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => { refreshAdminData(); loadLiveAdminData() }} disabled={loadingLive}>
              {loadingLive ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Badge tone="green" dot>Live MongoDB</Badge>
          </div>
        </div>
        <div className="admin-shell__content page page--admin">
          {page}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(userToDelete)}
        onClose={() => { if (!deletingUser) setUserToDelete(null) }}
        onConfirm={confirmDeleteUser}
        title={`Delete ${userToDelete?.name || userToDelete?.email || 'this user'}?`}
        description="This permanently deletes their MongoDB user account along with their owned projects, tasks, updates, chat messages, and purchases."
        confirmLabel={deletingUser ? 'Deleting…' : 'Delete user'}
        confirmIcon={Trash2}
      />
    </div>
  )
}

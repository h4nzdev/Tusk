import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  authService,
  bugService,
  clearAuthToken,
  createTuskSocket,
  getAuthToken,
  messageService,
  notificationService,
  paymentService,
  projectService,
  setAuthToken,
  taskService,
  updateService,
} from '../services'

const AppContext = createContext(null)

const THEME_KEY = 'tusk-theme'
const ACCOUNTS_KEY = 'tusk-accounts'
const SESSION_KEY = 'tusk-session'
const PURCHASES_KEY = 'tusk-purchases'
const PURCHASES_SEEDED_KEY = 'tusk-purchases-seeded'
const BUGS_KEY = 'tusk-bug-reports'
const BUGS_SEEDED_KEY = 'tusk-bug-reports-seeded'
const ADMIN_LOG_KEY = 'tusk-admin-log'

export const PLAN_PRICE = 99

export const DEFAULT_AI_MODULES = {
  chat: true,
  commitChecks: true,
  taskDrafting: true,
  repoAnalysis: true,
  clientPortalAi: true,
}

function normalizeAiModules(raw) {
  return {
    chat: raw?.chat !== false,
    commitChecks: raw?.commitChecks !== false,
    taskDrafting: raw?.taskDrafting !== false,
    repoAnalysis: raw?.repoAnalysis !== false,
    clientPortalAi: raw?.clientPortalAi !== false,
  }
}

export const ADMIN_EMAIL = 'admin@tusk.local'

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function workspaceKey(email) {
  return `tusk-workspace:${String(email || '').toLowerCase()}`
}

export const DEFAULT_MILESTONES = [
  { id: 'ms-discovery', label: 'Discovery & scope', done: false },
  { id: 'ms-design', label: 'Design system', done: false },
  { id: 'ms-build', label: 'Core build', done: false },
  { id: 'ms-qa', label: 'QA & accessibility', done: false },
  { id: 'ms-launch', label: 'Launch', done: false },
]

function emptyWorkspace() {
  return { projects: [], tasks: [], updates: [], sharing: {}, notifications: [], messages: [] }
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function toId(value) {
  if (!value) return ''
  return typeof value === 'string' ? value : String(value._id || value.id || value)
}

function formatDueDate(value) {
  if (!value) return ''
  const str = String(value)
  return str.includes('T') ? str.slice(0, 10) : str
}

export function mapApiProject(doc, prev) {
  const id = toId(doc._id || doc.id)
  const milestones = Array.isArray(doc.milestones)
    ? doc.milestones.map((m) => ({ id: toId(m._id || m.id), label: m.label, done: Boolean(m.done) }))
    : prev?.milestones ?? []
  const doneCount = milestones.filter((m) => m.done).length
  const progress = milestones.length ? Math.round((doneCount / milestones.length) * 100) : (prev?.progress ?? 0)
  const ownerObj = doc.owner && typeof doc.owner === 'object' ? doc.owner : null
  const ownerId = toId(doc.owner)
  const collaborators = Array.isArray(doc.collaborators)
    ? doc.collaborators
        .filter((c) => c && typeof c === 'object')
        .map((c) => ({
          id: toId(c._id || c.id),
          name: c.name || 'Developer',
          email: c.email || '',
          username: c.username || '',
        }))
    : (prev?.collaborators ?? [])
  return {
    id,
    ownerId,
    ownerInfo: ownerObj
      ? { id: ownerId, name: ownerObj.name || 'Owner', email: ownerObj.email || '', username: ownerObj.username || '' }
      : (prev?.ownerInfo ?? null),
    collaborators,
    name: doc.name ?? prev?.name ?? '',
    client: doc.clientName ?? doc.client ?? prev?.client ?? '',
    clientEmail: doc.clientEmail ?? prev?.clientEmail ?? '',
    category: prev?.category || 'Web app',
    logo: prev?.logo || '',
    description: doc.description ?? prev?.description ?? '',
    status: doc.status || prev?.status || 'Planning',
    health: prev?.health || 'on-track',
    accent: prev?.accent || 'indigo',
    repo: doc.repoUrl
      ? { name: doc.repoUrl, branch: 'main', connected: true, lastSynced: 'Synced' }
      : (prev?.repo ?? { name: null, branch: null, connected: false, lastSynced: null }),
    shared: Boolean(doc.shareEnabled),
    sharedWith: prev?.sharedWith ?? null,
    shareToken: doc.shareToken || '',
    startDate: doc.createdAt ? formatDueDate(doc.createdAt) : (prev?.startDate || 'Today'),
    dueDate: prev?.dueDate || 'Not set',
    progress,
    lastActivity: doc.updatedAt ? formatDueDate(doc.updatedAt) : 'Just now',
    notes: prev?.notes || '',
    shareViewOnly: doc.shareViewOnly !== undefined ? Boolean(doc.shareViewOnly) : (prev?.shareViewOnly ?? true),
    milestones,
  }
}

export function mapApiSharing(doc, prev) {
  const id = toId(doc._id || doc.id)
  const token = doc.shareToken || prev?.token || ''
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
  return {
    enabled: Boolean(doc.shareEnabled),
    token,
    link: token ? `${origin}/client/${token}` : `${origin}/client/${id}`,
    passcode: doc.sharePasscodeEnabled !== undefined ? Boolean(doc.sharePasscodeEnabled) : (prev?.passcode ?? false),
    passcodeValue: doc.sharePasscode !== undefined ? String(doc.sharePasscode || '') : (prev?.passcodeValue ?? ''),
    expires: prev?.expires ?? '30 days',
    clientAccount: prev?.clientAccount ?? false,
    viewOnly: doc.shareViewOnly !== undefined ? Boolean(doc.shareViewOnly) : (prev?.viewOnly ?? true),
    revoked: !doc.shareEnabled && Boolean(prev?.revoked),
  }
}

export function mapApiTask(doc, prev) {
  return {
    id: toId(doc._id || doc.id),
    projectId: toId(doc.project || doc.projectId || prev?.projectId),
    milestoneId: toId(doc.milestoneId),
    title: doc.title ?? prev?.title ?? '',
    description: doc.description ?? prev?.description ?? '',
    prompt: doc.prompt !== undefined ? (doc.prompt || null) : (prev?.prompt ?? null),
    status: doc.status || prev?.status || 'To do',
    priority: doc.priority || prev?.priority || 'Medium',
    assignee: prev?.assignee || 'me',
    due: formatDueDate(doc.dueDate) || prev?.due || '',
    github: prev?.github ?? null,
    labels: prev?.labels ?? [],
  }
}

export function mapApiUpdate(doc, prev, fallbackAuthor = 'You') {
  const status = String(doc.status || prev?.status || 'draft').toLowerCase() === 'published' ? 'published' : 'draft'
  return {
    id: toId(doc._id || doc.id),
    projectId: toId(doc.project || doc.projectId || prev?.projectId),
    milestoneId: toId(doc.milestoneId ?? prev?.milestoneId),
    title: doc.title ?? prev?.title ?? '',
    summary: doc.summary ?? prev?.summary ?? '',
    completed: Array.isArray(doc.completed) ? doc.completed : (prev?.completed ?? []),
    inProgress: Array.isArray(doc.inProgress) ? doc.inProgress : (prev?.inProgress ?? []),
    blockers: Array.isArray(doc.blockers) ? doc.blockers : (prev?.blockers ?? []),
    relatedTaskIds: prev?.relatedTaskIds ?? [],
    githubRefs: prev?.githubRefs ?? [],
    attachments: prev?.attachments ?? [],
    status,
    author: prev?.author || fallbackAuthor,
    createdAt: doc.createdAt || prev?.createdAt || new Date().toISOString(),
    updatedAt: doc.updatedAt || prev?.updatedAt || new Date().toISOString(),
    publishedAt: status === 'published' ? (prev?.publishedAt || doc.updatedAt || doc.createdAt || new Date().toISOString()) : null,
  }
}

export function mapApiMessage(doc) {
  return {
    id: toId(doc._id || doc.id),
    projectId: toId(doc.project || doc.projectId),
    senderRole: doc.senderRole === 'client' ? 'client' : 'developer',
    senderName: doc.senderName || (doc.senderRole === 'client' ? 'Client' : 'Developer'),
    text: doc.text || '',
    createdAt: doc.createdAt || new Date().toISOString(),
  }
}

function formatNotifTime(iso) {
  if (!iso) return 'Just now'
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return 'Just now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function mapApiNotification(doc) {
  return {
    id: toId(doc._id || doc.id),
    projectId: toId(doc.project || doc.projectId),
    type: doc.type || 'system',
    tone: doc.tone || 'blue',
    title: doc.title || 'Notification',
    body: doc.body || '',
    href: doc.href || '/overview',
    read: Boolean(doc.read),
    time: formatNotifTime(doc.createdAt),
    createdAt: doc.createdAt || new Date().toISOString(),
  }
}

export function mapApiBug(doc) {
  return {
    id: toId(doc._id || doc.id),
    name: doc.name || 'User',
    email: doc.email || '',
    subject: doc.subject || '',
    details: doc.details || '',
    status: doc.status || 'open',
    priority: doc.priority || 'Medium',
    adminNote: doc.adminNote || '',
    createdAt: doc.createdAt || new Date().toISOString(),
  }
}

function userToProfile(user) {
  return {
    name: user.name || '',
    email: normalizeEmail(user.email),
    role: user.role === 'admin' ? 'Admin' : user.role === 'client' ? 'Client' : 'Developer',
    location: '',
    timezone: 'Asia/Manila · GMT+8',
  }
}

function seedPurchases() {
  const demoUsers = [
    { name: 'Maria Clara Santos', email: 'maria.santos@gmail.com', role: 'Developer', location: 'Manila, PH' },
    { name: 'Joshua Reyes', email: 'j.reyes@studio.dev', role: 'Product Manager', location: 'Quezon City, PH' },
    { name: 'Ana Lim', email: 'ana.lim@freelance.io', role: 'Freelancer', location: 'Cebu, PH' },
    { name: 'Paolo Dela Cruz', email: 'paolo.dc@agencyco.ph', role: 'Project Manager', location: 'Makati, PH' },
  ]
  const accounts = readJSON(ACCOUNTS_KEY, [])
  const now = Date.now()
  const day = 86400000
  const seedAccount = (user, daysAgo) => ({
    email: user.email,
    password: '',
    social: 'google',
    createdAt: new Date(now - daysAgo * day).toISOString(),
    demo: true,
    profile: { name: user.name, email: user.email, role: user.role, location: user.location, timezone: 'Asia/Manila · GMT+8' },
    preferences: { compactSidebar: false, weekStartsMonday: true, emailDigest: true, taskAlerts: true, clientUpdates: true, weeklySummary: false },
    theme: 'system',
  })
  const extras = demoUsers.filter((u) => !accounts.some((a) => normalizeEmail(a.email) === u.email)).map((u) => seedAccount(u, 9 + demoUsers.indexOf(u) * 4))
  const allAccounts = [...extras, ...accounts]
  writeJSON(ACCOUNTS_KEY, allAccounts)
  const purchases = demoUsers.map((user, i) => ({
    id: `buy-demo-${i + 1}`,
    email: user.email,
    name: user.name,
    plan: 'Tusk Complete',
    amount: PLAN_PRICE,
    currency: 'PHP',
    status: i === 3 ? 'pending' : 'paid',
    method: i % 2 === 0 ? 'GCash' : 'Card',
    purchasedAt: new Date(now - (6 + i * 3) * day).toISOString(),
    demo: true,
  }))
  writeJSON(PURCHASES_KEY, purchases)
  try { localStorage.setItem(PURCHASES_SEEDED_KEY, '1') } catch { /* ignore */ }
}

function readPurchases() {
  try {
    if (!localStorage.getItem(PURCHASES_SEEDED_KEY)) seedPurchases()
  } catch { /* ignore */ }
  return readJSON(PURCHASES_KEY, [])
}

function readAccounts() {
  try {
    if (!localStorage.getItem(PURCHASES_SEEDED_KEY)) seedPurchases()
  } catch { /* ignore */ }
  return readJSON(ACCOUNTS_KEY, [])
}

function seedBugReports() {
  const now = Date.now()
  const day = 86400000
  const reports = [
    { id: 'bug-demo-1', name: 'Maria Clara Santos', email: 'maria.santos@gmail.com', subject: 'Task page does not load', details: 'I open Tasks and the page stays blank. I tried to refresh the page but it did not help.', status: 'open', priority: 'High', adminNote: '', createdAt: new Date(now - 2 * day).toISOString(), demo: true },
    { id: 'bug-demo-2', name: 'Joshua Reyes', email: 'j.reyes@studio.dev', subject: 'Wrong total in purchases', details: 'The amount shows the wrong value after I change a purchase status.', status: 'in review', priority: 'Medium', adminNote: 'Check totals after status change.', createdAt: new Date(now - 5 * day).toISOString(), demo: true },
  ]
  writeJSON(BUGS_KEY, reports)
  try { localStorage.setItem(BUGS_SEEDED_KEY, '1') } catch { /* ignore */ }
}

function readBugReports() {
  try {
    if (!localStorage.getItem(BUGS_SEEDED_KEY)) seedBugReports()
  } catch { /* ignore */ }
  return readJSON(BUGS_KEY, [])
}

export function AppProvider({ children }) {
  const [session, setSession] = useState(() => readJSON(SESSION_KEY, null))
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(
      getAuthToken() ||
        (typeof window !== 'undefined' && (window.location.hash || '').includes('oauth_token=')),
    ),
  )
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [updates, setUpdates] = useState([])
  const [sharing, setSharing] = useState({})
  const [notifications, setNotifications] = useState([])
  const [messages, setMessages] = useState([])
  const [toasts, setToasts] = useState([])
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'system'
    } catch {
      return 'system'
    }
  })
  const [profile, setProfile] = useState(null)
  const [preferences, setPreferences] = useState({
    compactSidebar: false,
    weekStartsMonday: true,
    emailDigest: true,
    taskAlerts: true,
    clientUpdates: true,
    weeklySummary: false,
  })
  const [allAccounts, setAllAccounts] = useState(() => readAccounts())
  const [allPurchases, setAllPurchases] = useState(() => readPurchases())
  const [allBugReports, setAllBugReports] = useState(() => readBugReports())
  const [aiUsage, setAiUsage] = useState(() => session?.aiUsage ?? null)
  const [aiModules, setAiModules] = useState(() => normalizeAiModules(session?.aiModules))
  const [mailStatus, setMailStatus] = useState({ configured: false, provider: 'none' })
  const [pinUnlocked, setPinUnlocked] = useState(() => {
    if (typeof window === 'undefined') return false
    if (/oauth_token=/.test(window.location.hash || '')) return false
    const key = session?.id || session?.email
    if (!key) return false
    try {
      return sessionStorage.getItem(`tusk-pin-unlocked:${key}`) === '1'
    } catch {
      return false
    }
  })
  const timers = useRef(new Map())
  const hydratedFor = useRef(null)
  const deletedTasksRef = useRef([])
  const taskUpdateSeqRef = useRef(new Map())

  const hasPaidPlan = useMemo(() => {
    if (getAuthToken()) return session?.plan === 'paid'
    if (session?.plan === 'paid') return true
    const email = normalizeEmail(session?.email)
    if (!email) return false
    return allPurchases.some((p) => normalizeEmail(p.email) === email && p.status === 'paid')
  }, [allPurchases, session?.email, session?.plan])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* storage can be unavailable in private mode */
    }
  }, [theme])

  useEffect(() => {
    const onUsage = (event) => {
      if (event.detail) setAiUsage(event.detail)
    }
    window.addEventListener('tusk:ai-usage', onUsage)
    return () => window.removeEventListener('tusk:ai-usage', onUsage)
  }, [])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((timer) => clearTimeout(timer))
  }, [])

  const toast = useCallback((message, tone = 'success', detail) => {
    const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`
    setToasts((current) => [...current, { id, message, tone, detail }])
    const timer = setTimeout(() => {
      setToasts((current) => [...current.filter((item) => item.id !== id)])
      timers.current.delete(id)
    }, 3600)
    timers.current.set(id, timer)
  }, [])

  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const [adminLog, setAdminLog] = useState(() => readJSON(ADMIN_LOG_KEY, []))

  const refreshAdminData = useCallback(() => {
    setAllAccounts(readAccounts())
    setAllPurchases(readPurchases())
    setAllBugReports(readBugReports())
    setAdminLog(readJSON(ADMIN_LOG_KEY, []))
  }, [])

  const logAdminAction = useCallback((action, detail = '') => {
    const entry = {
      id: `log-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      action,
      detail,
      at: new Date().toISOString(),
    }
    const next = [entry, ...readJSON(ADMIN_LOG_KEY, [])].slice(0, 50)
    writeJSON(ADMIN_LOG_KEY, next)
    setAdminLog(next)
  }, [])

  const purchasePlan = useCallback(
    async ({ method = 'GCash' } = {}) => {
      if (getAuthToken()) {
        try {
          const res = await paymentService.createCheckout()
          if (res?.checkoutUrl) {
            window.location.assign(res.checkoutUrl)
            return { redirecting: true }
          }
          return { error: 'Could not open PayMongo checkout.' }
        } catch (err) {
          toast('Checkout failed', 'error', err.message)
          return { error: err.message }
        }
      }
      const email = normalizeEmail(session?.email || profile?.email)
      if (!email) return { error: 'Sign in first, then buy the plan.' }
      const existing = readPurchases()
      const alreadyPaid = existing.some((p) => normalizeEmail(p.email) === email && p.status === 'paid')
      if (alreadyPaid) return { error: 'You already own Tusk Complete.' }
      const purchase = {
        id: `buy-${Date.now()}`,
        ref: `PM-${Date.now().toString().slice(-8)}`,
        email,
        name: profile?.name ?? email,
        plan: 'Tusk Complete',
        amount: PLAN_PRICE,
        currency: 'PHP',
        status: 'paid',
        method,
        purchasedAt: new Date().toISOString(),
      }
      writeJSON(PURCHASES_KEY, [purchase, ...existing])
      const accounts = readJSON(ACCOUNTS_KEY, [])
      writeJSON(ACCOUNTS_KEY, accounts.map((a) => (normalizeEmail(a.email) === email ? { ...a, plan: 'Tusk Complete', purchasedAt: purchase.purchasedAt } : a)))
      refreshAdminData()
      toast('Payment successful (demo)', 'success', `Tusk Complete · ₱${PLAN_PRICE} · ${method}`)
      return { purchase }
    },
    [profile, session, refreshAdminData, toast],
  )

  const markUserPaid = useCallback((email, method = 'Manual (admin)') => {
    const clean = normalizeEmail(email)
    const accounts = readJSON(ACCOUNTS_KEY, [])
    const account = accounts.find((a) => normalizeEmail(a.email) === clean)
    if (!clean || !account) return { error: 'User not found.' }
    const existing = readPurchases()
    if (existing.some((p) => normalizeEmail(p.email) === clean && p.status === 'paid')) {
      return { error: 'This user is already marked as paid.' }
    }
    const purchase = {
      id: `buy-${Date.now()}`,
      ref: `MAN-${Date.now().toString().slice(-8)}`,
      email: clean,
      name: account.profile?.name ?? clean,
      plan: 'Tusk Complete',
      amount: PLAN_PRICE,
      currency: 'PHP',
      status: 'paid',
      method,
      purchasedAt: new Date().toISOString(),
      manual: true,
    }
    writeJSON(PURCHASES_KEY, [purchase, ...existing])
    writeJSON(ACCOUNTS_KEY, accounts.map((a) => (normalizeEmail(a.email) === clean ? { ...a, plan: 'Tusk Complete', purchasedAt: purchase.purchasedAt } : a)))
    logAdminAction('Marked user as paid', clean)
    refreshAdminData()
    toast('User marked as paid', 'success', clean)
    return { purchase }
  }, [refreshAdminData, toast, logAdminAction])

  const setPurchaseStatus = useCallback(
    (id, status) => {
      const next = readPurchases().map((p) => (p.id === id ? { ...p, status } : p))
      writeJSON(PURCHASES_KEY, next)
      logAdminAction('Changed purchase status', `${id} → ${status}`)
      refreshAdminData()
      toast('Purchase updated', 'success', status)
    },
    [refreshAdminData, toast, logAdminAction],
  )

  const deletePurchase = useCallback(
    (id) => {
      writeJSON(PURCHASES_KEY, readPurchases().filter((p) => p.id !== id))
      logAdminAction('Deleted purchase', id)
      refreshAdminData()
      toast('Purchase removed', 'neutral')
    },
    [refreshAdminData, toast, logAdminAction],
  )

  const deleteUserAccount = useCallback(
    (email) => {
      const clean = normalizeEmail(email)
      if (clean === normalizeEmail(session?.email)) return { error: 'You cannot delete your own account here.' }
      writeJSON(ACCOUNTS_KEY, readJSON(ACCOUNTS_KEY, []).filter((a) => normalizeEmail(a.email) !== clean))
      logAdminAction('Deleted user', clean)
      refreshAdminData()
      toast('User removed', 'neutral', clean)
      return {}
    },
    [refreshAdminData, session, toast, logAdminAction],
  )

  const submitBugReport = useCallback(
    async ({ subject, details } = {}) => {
      const cleanSubject = String(subject || '').trim()
      const cleanDetails = String(details || '').trim()
      if (!cleanSubject) return { error: 'Write a short subject for the problem.' }
      if (cleanDetails.length < 10) return { error: 'Write a few more details about the problem.' }
      const name = profile?.name || session?.name || 'User'
      const email = normalizeEmail(session?.email || profile?.email)
      if (getAuthToken()) {
        try {
          const res = await bugService.create({ subject: cleanSubject, details: cleanDetails, name, email })
          const report = mapApiBug(res.report)
          setAllBugReports((current) => [report, ...current])
          toast('Bug report sent', 'success', 'Saved to Tusk backend.')
          return { report }
        } catch (err) {
          return { error: err.message }
        }
      }
      const report = {
        id: `bug-${Date.now()}`,
        name,
        email,
        subject: cleanSubject,
        details: cleanDetails,
        status: 'open',
        priority: 'Medium',
        adminNote: '',
        createdAt: new Date().toISOString(),
      }
      writeJSON(BUGS_KEY, [report, ...readBugReports()])
      refreshAdminData()
      toast('Bug report sent', 'success', 'Thank you. The developer can see it in the Admin Panel.')
      return { report }
    },
    [profile, session, refreshAdminData, toast],
  )

  const setBugReportStatus = useCallback(
    async (id, status) => {
      if (getAuthToken()) {
        try {
          const res = await bugService.update(id, { status })
          const updated = mapApiBug(res.report)
          setAllBugReports((current) => current.map((b) => (b.id === id ? updated : b)))
          logAdminAction('Changed bug status', `${id} → ${status}`)
          toast('Bug report updated', 'success', status)
          return
        } catch (err) {
          toast('Could not update bug report', 'error', err.message)
          return
        }
      }
      const next = readBugReports().map((b) => (b.id === id ? { ...b, status } : b))
      writeJSON(BUGS_KEY, next)
      logAdminAction('Changed bug status', `${id} → ${status}`)
      refreshAdminData()
      toast('Bug report updated', 'success', status)
    },
    [refreshAdminData, toast, logAdminAction],
  )

  const updateBugReport = useCallback(
    async (id, patch) => {
      if (getAuthToken()) {
        try {
          const res = await bugService.update(id, patch)
          const updated = mapApiBug(res.report)
          setAllBugReports((current) => current.map((b) => (b.id === id ? updated : b)))
          logAdminAction('Updated bug report', id)
          return
        } catch (err) {
          toast('Could not update bug report', 'error', err.message)
          return
        }
      }
      const next = readBugReports().map((b) => (b.id === id ? { ...b, ...patch } : b))
      writeJSON(BUGS_KEY, next)
      logAdminAction('Updated bug report', id)
      refreshAdminData()
    },
    [refreshAdminData, logAdminAction, toast],
  )

  const deleteBugReport = useCallback(
    (id) => {
      writeJSON(BUGS_KEY, readBugReports().filter((b) => b.id !== id))
      refreshAdminData()
      toast('Bug report removed', 'neutral')
    },
    [refreshAdminData, toast],
  )

  const applyWorkspace = useCallback((email, savedProfile) => {
    const data = { ...emptyWorkspace(), ...(readJSON(workspaceKey(email), {})) }
    setProjects(Array.isArray(data.projects) ? data.projects : [])
    setTasks(Array.isArray(data.tasks) ? data.tasks : [])
    setUpdates(Array.isArray(data.updates) ? data.updates : [])
    setSharing(data.sharing && typeof data.sharing === 'object' ? data.sharing : {})
    setNotifications(Array.isArray(data.notifications) ? data.notifications : [])
    setMessages(Array.isArray(data.messages) ? data.messages : [])
    if (savedProfile) {
      setProfile(savedProfile.profile ?? null)
      if (savedProfile.preferences) setPreferences(savedProfile.preferences)
      if (savedProfile.theme) setThemeState(savedProfile.theme)
    }
    hydratedFor.current = normalizeEmail(email)
  }, [])

  const loadBackendWorkspace = useCallback(async (user) => {
    const email = normalizeEmail(user?.email)
    const cached = readJSON(workspaceKey(email), {})
    const cachedProjects = new Map((cached.projects || []).map((p) => [p.id, p]))
    const cachedSharing = cached.sharing || {}
    const cachedTasks = new Map((cached.tasks || []).map((t) => [t.id, t]))
    const cachedUpdates = new Map((cached.updates || []).map((u) => [u.id, u]))

    const [projRes, taskRes, updateRes, notifRes] = await Promise.all([
      projectService.list(),
      taskService.list(),
      updateService.list(),
      notificationService.list().catch(() => ({ notifications: [] })),
    ])

    const rawProjects = Array.isArray(projRes?.projects) ? projRes.projects : []
    const mappedProjects = rawProjects.map((doc) => mapApiProject(doc, cachedProjects.get(toId(doc._id))))
    const mappedSharing = {}
    for (const doc of rawProjects) {
      const id = toId(doc._id)
      mappedSharing[id] = mapApiSharing(doc, cachedSharing[id])
    }
    const mappedTasks = (Array.isArray(taskRes?.tasks) ? taskRes.tasks : []).map((doc) =>
      mapApiTask(doc, cachedTasks.get(toId(doc._id))),
    )
    const mappedUpdates = (Array.isArray(updateRes?.updates) ? updateRes.updates : []).map((doc) =>
      mapApiUpdate(doc, cachedUpdates.get(toId(doc._id)), user?.name || 'You'),
    )

    const msgLists = await Promise.all(
      rawProjects.map((doc) =>
        messageService
          .list(toId(doc._id))
          .then((r) => (Array.isArray(r?.messages) ? r.messages.map(mapApiMessage) : []))
          .catch(() => []),
      ),
    )

    setProjects(mappedProjects)
    setSharing(mappedSharing)
    setTasks(mappedTasks)
    setUpdates(mappedUpdates)
    setMessages(msgLists.flat())
    const apiNotifs = Array.isArray(notifRes?.notifications) ? notifRes.notifications.map(mapApiNotification) : null
    setNotifications(apiNotifs ?? (Array.isArray(cached.notifications) ? cached.notifications : []))
    setProfile(userToProfile(user))
    hydratedFor.current = email

    if (user?.role === 'admin') {
      bugService
        .list()
        .then((r) => {
          if (Array.isArray(r?.reports)) setAllBugReports(r.reports.map(mapApiBug))
        })
        .catch(() => {})
    }
  }, [])

  const refreshWorkspace = useCallback(async () => {
    if (!getAuthToken() || !session) return
    await loadBackendWorkspace(session)
  }, [loadBackendWorkspace, session])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || ''
      const params = new URLSearchParams(window.location.search)
      const match = hash.match(/oauth_token=([^&]+)/)
      const authErr = params.get('auth_error')
      if (match?.[1]) {
        setAuthToken(decodeURIComponent(match[1]))
        try {
          Object.keys(sessionStorage).forEach((k) => {
            if (k.startsWith('tusk-pin-unlocked:')) sessionStorage.removeItem(k)
          })
        } catch { /* ignore */ }
        setPinUnlocked(false)
        window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`)
      }
      if (authErr) {
        toast('Google sign-in failed', 'error', authErr.replace(/_/g, ' '))
        params.delete('auth_error')
        const clean = params.toString()
        window.history.replaceState({}, '', `${window.location.pathname}${clean ? `?${clean}` : ''}`)
      }
    }

    const token = getAuthToken()
    if (!token) {
      setAuthLoading(false)
      if (!session?.email) {
        hydratedFor.current = null
        setProfile(null)
        setProjects([])
        setTasks([])
        setUpdates([])
        setSharing({})
        setNotifications([])
        setMessages([])
        return
      }
      const accounts = readJSON(ACCOUNTS_KEY, [])
      const account = accounts.find((item) => normalizeEmail(item.email) === normalizeEmail(session.email))
      if (!account) {
        writeJSON(SESSION_KEY, null)
        setSession(null)
        return
      }
      applyWorkspace(account.email, account)
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await authService.me()
        if (cancelled) return
        const user = res.user
        const nextSession = {
          id: user.id,
          email: normalizeEmail(user.email),
          name: user.name,
          username: user.username || '',
          role: user.role,
          plan: user.plan,
          groqKeyConfigured: Boolean(user.groqKeyConfigured),
          aiModules: normalizeAiModules(user.aiModules),
          emailNotifications: user.emailNotifications !== false,
          passcodeEnabled: Boolean(user.passcodeEnabled),
          aiUsage: user.aiUsage ?? null,
          signedInAt: session?.signedInAt || new Date().toISOString(),
        }
        writeJSON(SESSION_KEY, nextSession)
        setSession(nextSession)
        try {
          const pinKey = nextSession.id || nextSession.email
          setPinUnlocked(Boolean(pinKey && sessionStorage.getItem(`tusk-pin-unlocked:${pinKey}`) === '1'))
        } catch {
          setPinUnlocked(false)
        }
        if (user.aiUsage) setAiUsage(user.aiUsage)
        setAiModules(normalizeAiModules(user.aiModules))
        if (res.mail) setMailStatus(res.mail)
        await loadBackendWorkspace(user)

        if (typeof window !== 'undefined') {
          const searchParams = new URLSearchParams(window.location.search)
          const hashQuery = (window.location.hash || '').split('?')[1] || ''
          const hashParams = new URLSearchParams(hashQuery)
          const paymentStatus = searchParams.get('payment') || hashParams.get('payment')
          const purchaseId = searchParams.get('purchase') || hashParams.get('purchase')
          if (paymentStatus) {
            if (paymentStatus === 'success' && purchaseId) {
              try {
                const verify = await paymentService.verifyPurchase(purchaseId)
                if (verify?.paid) {
                  const upgraded = { ...nextSession, plan: 'paid' }
                  writeJSON(SESSION_KEY, upgraded)
                  setSession(upgraded)
                  window.dispatchEvent(new CustomEvent('tusk:payment-unlocked'))
                  toast('Payment confirmed!', 'success', 'Tusk Complete is now unlocked.')
                } else {
                  toast('Payment pending', 'neutral', 'We will unlock Tusk Complete as soon as Xendit confirms.')
                }
              } catch (err) {
                toast('Could not verify payment', 'error', err.message)
              }
            } else if (paymentStatus === 'cancelled') {
              toast('Payment cancelled', 'neutral', 'You can upgrade anytime.')
            }
            searchParams.delete('payment')
            searchParams.delete('purchase')
            hashParams.delete('payment')
            hashParams.delete('purchase')
            const cleanSearch = searchParams.toString()
            const hashPath = (window.location.hash || '#/overview').split('?')[0]
            const cleanHashQuery = hashParams.toString()
            const cleanHash = cleanHashQuery ? `${hashPath}?${cleanHashQuery}` : hashPath
            window.history.replaceState(
              {},
              '',
              `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${cleanHash}`,
            )
          }
        }
      } catch (err) {
        if (cancelled) return
        if (err.status === 401) {
          clearAuthToken()
          writeJSON(SESSION_KEY, null)
          setSession(null)
          setProfile(null)
          hydratedFor.current = null
        } else if (session?.email) {
          setProfile((prev) => prev || userToProfile(session))
          toast('Backend offline', 'error', err.message)
        }
      } finally {
        if (!cancelled) setAuthLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.email])

  useEffect(() => {
    if (!session?.email || hydratedFor.current !== normalizeEmail(session.email)) return
    writeJSON(workspaceKey(session.email), { projects, tasks, updates, sharing, notifications, messages })
  }, [projects, tasks, updates, sharing, notifications, messages, session])

  useEffect(() => {
    if (!session?.email) return undefined
    const key = workspaceKey(session.email)
    const onStorage = (event) => {
      if (event.key !== key || !event.newValue) return
      try {
        const data = JSON.parse(event.newValue)
        if (Array.isArray(data?.messages)) setMessages(data.messages)
      } catch { /* ignore */ }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [session?.email])

  useEffect(() => {
    if (!session?.email || !profile) return
    const accounts = readJSON(ACCOUNTS_KEY, [])
    writeJSON(
      ACCOUNTS_KEY,
      accounts.map((item) =>
        normalizeEmail(item.email) === normalizeEmail(session.email)
          ? { ...item, profile, preferences, theme }
          : item,
      ),
    )
  }, [profile, preferences, theme, session])

  const persistSession = useCallback((account) => {
    const next = { email: account.email, name: account.profile.name, signedInAt: new Date().toISOString() }
    writeJSON(SESSION_KEY, next)
    setSession(next)
  }, [])

  const register = useCallback(
    async ({ name, email, password, agreed = true }) => {
      if (agreed === false) return { error: 'Please read and agree to the Terms and Privacy Policy first.' }
      const cleanName = String(name || '').trim()
      const cleanEmail = normalizeEmail(email)
      if (!cleanName) return { error: 'Enter your name.' }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { error: 'Enter a valid email address.' }
      if (!password || password.length < 6) return { error: 'Use at least 6 characters for the password.' }

      try {
        const res = await authService.register({ name: cleanName, email: cleanEmail, password })
        setAuthToken(res.token)
        const user = res.user
        const nextSession = {
          id: user.id,
          email: normalizeEmail(user.email),
          name: user.name,
          role: user.role,
          plan: user.plan,
          signedInAt: new Date().toISOString(),
        }
        writeJSON(SESSION_KEY, nextSession)
        setSession(nextSession)
        setProfile(userToProfile(user))
        await loadBackendWorkspace(user)
        toast('Account created', 'success', `Welcome, ${cleanName.split(' ')[0]}. Your workspace is ready.`)
        return { account: user }
      } catch (err) {
        return { error: err.message }
      }
    },
    [loadBackendWorkspace, toast],
  )

  const login = useCallback(
    async ({ email, password }) => {
      const cleanEmail = normalizeEmail(email)
      if (!cleanEmail || !password) return { error: 'Email and password are required.' }
      try {
        const res = await authService.login({ email: cleanEmail, password })
        setAuthToken(res.token)
        try {
          Object.keys(sessionStorage).forEach((k) => {
            if (k.startsWith('tusk-pin-unlocked:')) sessionStorage.removeItem(k)
          })
        } catch { /* ignore */ }
        setPinUnlocked(false)
        const user = res.user
        const nextSession = {
          id: user.id,
          email: normalizeEmail(user.email),
          name: user.name,
          username: user.username || '',
          role: user.role,
          plan: user.plan,
          groqKeyConfigured: Boolean(user.groqKeyConfigured),
          aiModules: normalizeAiModules(user.aiModules),
          emailNotifications: user.emailNotifications !== false,
          passcodeEnabled: Boolean(user.passcodeEnabled),
          aiUsage: user.aiUsage ?? null,
          signedInAt: new Date().toISOString(),
        }
        writeJSON(SESSION_KEY, nextSession)
        setSession(nextSession)
        setAiModules(normalizeAiModules(user.aiModules))
        if (user.aiUsage) setAiUsage(user.aiUsage)
        setProfile(userToProfile(user))
        await loadBackendWorkspace(user)
        toast('Welcome back', 'success', user.name)
        return { account: user }
      } catch (err) {
        return { error: err.message }
      }
    },
    [loadBackendWorkspace, toast],
  )

  const completeOAuthToken = useCallback(
    async (token) => {
      setAuthToken(token)
      try {
        Object.keys(sessionStorage).forEach((k) => {
          if (k.startsWith('tusk-pin-unlocked:')) sessionStorage.removeItem(k)
        })
      } catch { /* ignore */ }
      setPinUnlocked(false)
      const res = await authService.me()
      const user = res.user
      const nextSession = {
        id: user.id,
        email: normalizeEmail(user.email),
        name: user.name,
        username: user.username || '',
        role: user.role,
        plan: user.plan,
        groqKeyConfigured: Boolean(user.groqKeyConfigured),
        aiModules: normalizeAiModules(user.aiModules),
        emailNotifications: user.emailNotifications !== false,
        passcodeEnabled: Boolean(user.passcodeEnabled),
        aiUsage: user.aiUsage ?? null,
        signedInAt: new Date().toISOString(),
      }
      writeJSON(SESSION_KEY, nextSession)
      setSession(nextSession)
      if (user.aiUsage) setAiUsage(user.aiUsage)
      setAiModules(normalizeAiModules(user.aiModules))
      if (res.mail) setMailStatus(res.mail)
      setProfile(userToProfile(user))
      await loadBackendWorkspace(user)
      if (typeof window !== 'undefined') {
        const currentHash = window.location.hash || ''
        if (!currentHash || currentHash === '#/auth' || currentHash === '#/login' || currentHash === '#/welcome') {
          window.location.hash = '#/overview'
        }
        window.focus?.()
      }
      toast('Signed in with Google', 'success', user.name)
      return { account: user }
    },
    [loadBackendWorkspace, toast],
  )

  const socialLogin = useCallback(
    async (provider) => {
      if (provider !== 'google') return { error: 'Use Google or email to sign in.' }

      // Open centered modal-like popup synchronously on click so browsers don't block it
      const width = 500
      const height = 640
      const left = Math.max(0, Math.round((window.screenX ?? 0) + ((window.outerWidth || 1024) - width) / 2))
      const top = Math.max(0, Math.round((window.screenY ?? 0) + ((window.outerHeight || 768) - height) / 2))
      const popup = window.open(
        'about:blank',
        'tusk-google-oauth',
        `width=${width},height=${height},left=${left},top=${top},popup=yes,resizable=yes,scrollbars=yes`,
      )

      try {
        const res = await authService.getGoogleUrl({ popup: Boolean(popup) })
        if (!res?.url) {
          popup?.close()
          return { error: 'Could not start Google sign-in.' }
        }

        // Graceful fallback if the browser blocked popups
        if (!popup) {
          window.location.assign(res.url)
          return { redirecting: true }
        }

        popup.location.href = res.url
        popup.focus?.()

        return await new Promise((resolve) => {
          let settled = false
          let channel = null
          let closeTimer = null

          try { localStorage.removeItem('tusk-oauth-popup-result') } catch { /* ignore */ }

          const cleanup = () => {
            window.removeEventListener('message', onMessage)
            window.removeEventListener('storage', onStorage)
            if (channel) {
              try { channel.close() } catch { /* ignore */ }
            }
            if (closeTimer) clearInterval(closeTimer)
          }

          const handlePayload = async (data) => {
            if (settled || data?.type !== 'tusk:google-oauth') return
            settled = true
            cleanup()
            try { localStorage.removeItem('tusk-oauth-popup-result') } catch { /* ignore */ }
            try { popup.close() } catch { /* ignore */ }
            if (data.error || !data.token) {
              const reason = String(data.error || 'cancelled').replace(/_/g, ' ')
              resolve({ error: reason === 'cancelled' ? '' : `Google sign-in failed (${reason}).` })
              return
            }
            try {
              const done = await completeOAuthToken(data.token)
              resolve(done)
            } catch (err) {
              resolve({ error: err.message || 'Could not complete Google sign-in.' })
            }
          }

          const onMessage = (event) => {
            if (event.origin !== window.location.origin) return
            void handlePayload(event.data)
          }

          const onStorage = (event) => {
            if (event.key !== 'tusk-oauth-popup-result' || !event.newValue) return
            try {
              void handlePayload(JSON.parse(event.newValue))
            } catch { /* ignore */ }
          }

          window.addEventListener('message', onMessage)
          window.addEventListener('storage', onStorage)
          if (typeof BroadcastChannel !== 'undefined') {
            channel = new BroadcastChannel('tusk-google-oauth')
            channel.onmessage = (event) => void handlePayload(event.data)
          }

          closeTimer = setInterval(() => {
            if (popup.closed && !settled) {
              // Check localStorage one last time in case storage event raced with popup closing
              try {
                const raw = localStorage.getItem('tusk-oauth-popup-result')
                if (raw) {
                  void handlePayload(JSON.parse(raw))
                  return
                }
              } catch { /* ignore */ }
              settled = true
              cleanup()
              resolve({ cancelled: true })
            }
          }, 300)
        })
      } catch (err) {
        popup?.close()
        return { error: err.message }
      }
    },
    [completeOAuthToken],
  )

  const logout = useCallback(() => {
    clearAuthToken()
    writeJSON(SESSION_KEY, null)
    try {
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('tusk-pin-unlocked:')) sessionStorage.removeItem(k)
      })
    } catch { /* ignore */ }
    setPinUnlocked(false)
    setSession(null)
    setProfile(null)
    hydratedFor.current = null
  }, [])

  const createTask = useCallback(
    async (values) => {
      if (getAuthToken()) {
        try {
          const res = await taskService.create({
            projectId: values.projectId,
            milestoneId: values.milestoneId || null,
            title: values.title.trim(),
            description: (values.description || '').trim(),
            prompt: typeof values.prompt === 'string' && values.prompt.trim() ? values.prompt.trim() : null,
            status: values.status || 'To do',
            priority: values.priority || 'Medium',
            dueDate: values.due || null,
          })
          const task = mapApiTask(res.task, {
            assignee: values.assignee,
            github: values.github?.ref ? values.github : null,
            labels: values.labels ?? [],
          })
          setTasks((current) => [task, ...current.filter((t) => t.id !== task.id)])
          toast('Task created', 'success', task.title)
          return task
        } catch (err) {
          toast('Could not create task', 'error', err.message)
          return null
        }
      }
      const task = {
        id: `t-${Date.now()}`,
        projectId: values.projectId,
        milestoneId: values.milestoneId ?? '',
        title: values.title.trim(),
        description: values.description.trim(),
        prompt: typeof values.prompt === 'string' && values.prompt.trim() ? values.prompt.trim() : null,
        status: values.status,
        priority: values.priority,
        assignee: values.assignee,
        due: values.due,
        github: values.github?.ref ? values.github : null,
        labels: values.labels ?? [],
      }
      setTasks((current) => [task, ...current])
      toast('Task created', 'success', task.title)
      return task
    },
    [toast],
  )

  const addTasksToMilestone = useCallback(
    async ({ projectId, milestoneId, titles }) => {
      const clean = (Array.isArray(titles) ? titles : [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
      if (!projectId || !milestoneId || clean.length === 0) return []
      if (getAuthToken()) {
        try {
          const res = await taskService.createMany({ projectId, milestoneId, titles: clean })
          const newTasks = (res.tasks || []).map((doc) =>
            mapApiTask(doc, { assignee: profile?.email ?? 'me' }),
          )
          const ids = new Set(newTasks.map((t) => t.id))
          setTasks((current) => [...newTasks, ...current.filter((t) => !ids.has(t.id))])
          toast(
            newTasks.length === 1 ? 'Task added to milestone' : `${newTasks.length} tasks added to milestone`,
            'success',
          )
          return newTasks
        } catch (err) {
          toast('Could not add tasks', 'error', err.message)
          return []
        }
      }
      const now = Date.now()
      const newTasks = clean.map((title, index) => ({
        id: `t-${now}-${index}-${Math.random().toString(16).slice(2, 6)}`,
        projectId,
        milestoneId,
        title,
        description: '',
        status: 'To do',
        priority: 'Medium',
        assignee: profile?.email ?? 'me',
        due: '',
        github: null,
        labels: [],
      }))
      setTasks((current) => [...newTasks, ...current])
      toast(
        newTasks.length === 1 ? 'Task added to milestone' : `${newTasks.length} tasks added to milestone`,
        'success',
      )
      return newTasks
    },
    [profile, toast],
  )

  const updateTask = useCallback(
    async (id, patch, { silent = true } = {}) => {
      let previous = null
      setTasks((current) =>
        current.map((task) => {
          if (task.id !== id) return task
          previous = task
          return { ...task, ...patch }
        }),
      )
      if (getAuthToken()) {
        const seq = (taskUpdateSeqRef.current.get(id) || 0) + 1
        taskUpdateSeqRef.current.set(id, seq)
        try {
          const apiPatch = {}
          if (patch.title !== undefined) apiPatch.title = patch.title
          if (patch.description !== undefined) apiPatch.description = patch.description
          if (patch.prompt !== undefined) apiPatch.prompt = typeof patch.prompt === 'string' && patch.prompt.trim() ? patch.prompt.trim() : null
          if (patch.status !== undefined) apiPatch.status = patch.status
          if (patch.priority !== undefined) apiPatch.priority = patch.priority
          if (patch.due !== undefined) apiPatch.dueDate = patch.due || null
          if (patch.milestoneId !== undefined) apiPatch.milestoneId = patch.milestoneId || null
          const res = await taskService.update(id, apiPatch)
          if (taskUpdateSeqRef.current.get(id) === seq) {
            setTasks((current) =>
              current.map((task) => (task.id === id ? mapApiTask(res.task, { ...task, ...patch }) : task)),
            )
          }
          if (!silent) toast('Task updated', 'success')
          return
        } catch (err) {
          if (previous && taskUpdateSeqRef.current.get(id) === seq) {
            setTasks((current) => current.map((task) => (task.id === id ? previous : task)))
          }
          toast('Could not update task', 'error', err.message)
          return
        }
      }
      if (!silent) toast('Task updated', 'success')
    },
    [toast],
  )

  const deleteTask = useCallback(
    async (id) => {
      const target = tasks.find((task) => task.id === id)
      if (getAuthToken()) {
        try {
          await taskService.remove(id)
          setTasks((current) => current.filter((task) => task.id !== id))
          if (target) deletedTasksRef.current = [...deletedTasksRef.current.slice(-9), target]
          toast('Task deleted', 'neutral', 'Press Ctrl+Z to undo')
          return
        } catch (err) {
          toast('Could not delete task', 'error', err.message)
          return
        }
      }
      setTasks((current) => current.filter((task) => task.id !== id))
      if (target) deletedTasksRef.current = [...deletedTasksRef.current.slice(-9), target]
      toast('Task deleted', 'neutral', 'Press Ctrl+Z to undo')
    },
    [tasks, toast],
  )

  const deleteTasks = useCallback(
    async (ids) => {
      const cleanIds = Array.from(new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean)))
      if (!cleanIds.length) return false
      const idSet = new Set(cleanIds)
      const removed = tasks.filter((t) => idSet.has(t.id))
      if (getAuthToken()) {
        try {
          await taskService.removeMany(cleanIds)
          setTasks((current) => current.filter((t) => !idSet.has(t.id)))
          if (removed.length) {
            deletedTasksRef.current = [...deletedTasksRef.current, ...removed].slice(-20)
          }
          toast(
            `${cleanIds.length} task${cleanIds.length === 1 ? '' : 's'} deleted`,
            'neutral',
          )
          return true
        } catch (err) {
          toast('Could not delete tasks', 'error', err.message)
          return false
        }
      }
      setTasks((current) => current.filter((t) => !idSet.has(t.id)))
      if (removed.length) {
        deletedTasksRef.current = [...deletedTasksRef.current, ...removed].slice(-20)
      }
      toast(`${cleanIds.length} task${cleanIds.length === 1 ? '' : 's'} deleted`, 'neutral')
      return true
    },
    [tasks, toast],
  )

  const undoDeleteTask = useCallback(async () => {
    const last = deletedTasksRef.current.pop()
    if (!last) return null
    if (getAuthToken()) {
      try {
        const res = await taskService.create({
          projectId: last.projectId,
          milestoneId: last.milestoneId || null,
          title: last.title,
          description: last.description || '',
          prompt: last.prompt || null,
          status: last.status || 'To do',
          priority: last.priority || 'Medium',
          dueDate: last.due || null,
        })
        const restored = mapApiTask(res.task, last)
        setTasks((current) => [restored, ...current.filter((t) => t.id !== restored.id)])
        toast('Task restored', 'success', restored.title)
        return restored
      } catch (err) {
        deletedTasksRef.current.push(last)
        toast('Could not restore task', 'error', err.message)
        return null
      }
    }
    setTasks((current) => [last, ...current])
    toast('Task restored', 'success', last.title)
    return last
  }, [toast])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      if (event.key.toLowerCase() !== 'z') return
      const tag = event.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) return
      if (deletedTasksRef.current.length === 0) return
      event.preventDefault()
      undoDeleteTask()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undoDeleteTask])

  const createProject = useCallback(
    async (values) => {
      if (getAuthToken()) {
        try {
          const res = await projectService.create({
            name: values.name.trim(),
            clientName: values.client.trim(),
            clientEmail: (values.clientEmail || '').trim(),
            description: (values.description || '').trim(),
            status: 'Planning',
            repoUrl: values.repo || '',
            repoSummary: values.repoSummary || '',
          })
          let doc = res.project
          const initialMilestones = Array.isArray(values.milestones)
            ? values.milestones
                .map((item) => (typeof item === 'string' ? item.trim() : String(item?.label || '').trim()))
                .filter(Boolean)
            : []
          for (const label of initialMilestones) {
            const mRes = await projectService.addMilestone(toId(doc._id), label)
            if (mRes?.project) doc = mRes.project
          }
          const project = mapApiProject(doc, {
            category: values.category || 'Web app',
            logo: values.logo || '',
            dueDate: values.dueDate || 'Not set',
          })
          setProjects((current) => [project, ...current])
          setSharing((current) => ({ ...current, [project.id]: mapApiSharing(doc) }))
          toast('Project created', 'success', project.name)
          return project
        } catch (err) {
          toast('Could not create project', 'error', err.message)
          return null
        }
      }
      if (!hasPaidPlan && projects.length >= 1) {
        toast('Free plan limit', 'error', 'You can add only 1 project on the free plan. Pay to add more.')
        return null
      }
      const baseId =
        values.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, 24) || `project-${Date.now()}`
      const id = projects.some((item) => item.id === baseId) ? `${baseId}-${Date.now().toString().slice(-6)}` : baseId
      const project = {
        id,
        name: values.name.trim(),
        client: values.client.trim(),
        category: values.category || 'Web app',
        logo: values.logo || '',
        description: values.description.trim(),
        status: 'Planning',
        health: 'on-track',
        accent: 'indigo',
        repo: values.repo
          ? { name: values.repo, branch: 'main', connected: true, lastSynced: 'Demo record' }
          : { name: null, branch: null, connected: false, lastSynced: null },
        shared: false,
        sharedWith: null,
        startDate: 'Today',
        dueDate: values.dueDate || 'Not set',
        progress: 0,
        lastActivity: 'Just now',
        notes: '',
        milestones: Array.isArray(values.milestones)
          ? values.milestones
              .map((item, idx) => {
                const label = typeof item === 'string' ? item.trim() : String(item?.label || '').trim()
                if (!label) return null
                return {
                  id: `ms-${Date.now()}-${idx}`,
                  label,
                  done: false,
                }
              })
              .filter(Boolean)
          : [],
      }
      setProjects((current) => [project, ...current])
      setSharing((current) => ({
        ...current,
        [id]: {
          enabled: false,
          link: `https://share.tusk.local/s/${id}`,
          passcode: false,
          passcodeValue: '',
          expires: '30 days',
          clientAccount: false,
          viewOnly: true,
          revoked: false,
        },
      }))
      toast('Project created', 'success', project.name)
      return project
    },
    [projects, toast, hasPaidPlan],
  )

  const updateProjectRepo = useCallback(
    async (projectId, repoUrl) => {
      const clean = String(repoUrl || '').trim()
      if (getAuthToken()) {
        try {
          const res = await projectService.update(projectId, { repoUrl: clean })
          setProjects((current) =>
            current.map((p) => (p.id === projectId ? mapApiProject(res.project, p) : p)),
          )
          toast(clean ? 'Repository linked' : 'Repository unlinked', 'success', clean || undefined)
          return true
        } catch (err) {
          toast('Could not update repository', 'error', err.message)
          return false
        }
      }
      setProjects((current) =>
        current.map((p) =>
          p.id === projectId
            ? {
                ...p,
                repo: clean
                  ? { name: clean, branch: 'main', connected: true, lastSynced: 'Local' }
                  : { name: null, branch: null, connected: false, lastSynced: null },
              }
            : p,
        ),
      )
      toast(clean ? 'Repository linked' : 'Repository unlinked', 'success', clean || undefined)
      return true
    },
    [toast],
  )

  const updateProjectClientEmail = useCallback(
    async (projectId, clientEmail) => {
      const clean = String(clientEmail || '').trim().toLowerCase()
      if (getAuthToken()) {
        try {
          const res = await projectService.update(projectId, { clientEmail: clean })
          setProjects((current) =>
            current.map((p) => (p.id === projectId ? mapApiProject(res.project, p) : p)),
          )
          toast(
            clean ? 'Client email saved' : 'Client email removed',
            'success',
            clean ? `Updates, milestones & messages will notify ${clean}.` : 'Client email alerts disabled for this project.',
          )
          return true
        } catch (err) {
          toast('Could not save client email', 'error', err.message)
          return false
        }
      }
      setProjects((current) => current.map((p) => (p.id === projectId ? { ...p, clientEmail: clean } : p)))
      toast('Client email saved', 'success')
      return true
    },
    [toast],
  )

  const updateAiModules = useCallback(
    async (patch) => {
      const prev = aiModules
      const next = normalizeAiModules({ ...prev, ...(patch || {}) })
      setAiModules(next)
      setSession((cur) => {
        const updated = cur ? { ...cur, aiModules: next } : cur
        if (updated) writeJSON(SESSION_KEY, updated)
        return updated
      })
      if (!getAuthToken()) return { aiModules: next }
      try {
        const res = await authService.updateAiModules(patch)
        const synced = normalizeAiModules(res?.user?.aiModules ?? next)
        setAiModules(synced)
        setSession((cur) => {
          const updated = cur ? { ...cur, aiModules: synced } : cur
          if (updated) writeJSON(SESSION_KEY, updated)
          return updated
        })
        return { aiModules: synced }
      } catch (err) {
        setAiModules(prev)
        toast('Could not update AI module', 'error', err.message)
        return { error: err.message }
      }
    },
    [aiModules, toast],
  )

  const saveUsername = useCallback(
    async (username) => {
      const clean = String(username || '').trim().replace(/^@+/, '').toLowerCase()
      if (!/^[a-z0-9._-]{3,24}$/.test(clean)) {
        return { error: 'Use 3–24 characters: letters, numbers, dots, underscores, or hyphens.' }
      }
      if (getAuthToken()) {
        try {
          const res = await authService.setUsername(clean)
          const updatedUsername = res?.user?.username || clean
          setSession((prev) => {
            const next = prev ? { ...prev, username: updatedUsername } : prev
            if (next) writeJSON(SESSION_KEY, next)
            return next
          })
          toast('Username saved', 'success', `Teammates can now invite you as @${updatedUsername}.`)
          return { username: updatedUsername }
        } catch (err) {
          return { error: err.message }
        }
      }
      setSession((prev) => {
        const next = prev ? { ...prev, username: clean } : prev
        if (next) writeJSON(SESSION_KEY, next)
        return next
      })
      toast('Username saved', 'success', `@${clean}`)
      return { username: clean }
    },
    [toast],
  )

  const savePasscode = useCallback(
    async (passcode) => {
      const pin = String(passcode || '').trim()
      if (!/^\d{4,6}$/.test(pin)) {
        return { error: 'Passcode must be 4 to 6 digits (numbers only).' }
      }
      if (!getAuthToken()) return { error: 'Sign in with a backend account to set a passcode.' }
      try {
        const res = await authService.setPasscode(pin)
        setSession((prev) => {
          const next = prev ? { ...prev, passcodeEnabled: true } : prev
          if (next) writeJSON(SESSION_KEY, next)
          return next
        })
        const pinKey = res?.user?.id || session?.id || session?.email
        try {
          if (pinKey) sessionStorage.setItem(`tusk-pin-unlocked:${pinKey}`, '1')
        } catch { /* ignore */ }
        setPinUnlocked(true)
        toast('Passcode saved', 'success', 'Your workspace is now protected by your PIN.')
        return { ok: true }
      } catch (err) {
        return { error: err.message }
      }
    },
    [session?.id, session?.email, toast],
  )

  const verifyPasscode = useCallback(async (passcode) => {
    const pin = String(passcode || '').trim()
    if (!/^\d{4,6}$/.test(pin)) return { error: 'Enter your 4 to 6 digit passcode.' }
    try {
      await authService.verifyPasscode(pin)
      const pinKey = session?.id || session?.email
      try {
        if (pinKey) sessionStorage.setItem(`tusk-pin-unlocked:${pinKey}`, '1')
      } catch { /* ignore */ }
      setPinUnlocked(true)
      return { ok: true }
    } catch (err) {
      return { error: err.message }
    }
  }, [session?.id, session?.email])

  const removePasscode = useCallback(
    async (passcode) => {
      if (!getAuthToken()) return { error: 'Sign in first.' }
      try {
        await authService.removePasscode(passcode)
        setSession((prev) => {
          const next = prev ? { ...prev, passcodeEnabled: false } : prev
          if (next) writeJSON(SESSION_KEY, next)
          return next
        })
        try {
          Object.keys(sessionStorage).forEach((k) => {
            if (k.startsWith('tusk-pin-unlocked:')) sessionStorage.removeItem(k)
          })
        } catch { /* ignore */ }
        setPinUnlocked(false)
        toast('Passcode removed', 'neutral', 'Login PIN lock has been turned off.')
        return { ok: true }
      } catch (err) {
        return { error: err.message }
      }
    },
    [toast],
  )

  const inviteCollaborator = useCallback(
    async (projectId, identifier) => {
      const clean = String(identifier || '').trim()
      if (!clean) return { error: 'Enter a developer @username or email.' }
      if (!getAuthToken()) return { error: 'Sign in with a backend account to invite collaborators.' }
      try {
        const res = await projectService.inviteCollaborator(projectId, clean)
        if (res?.project) {
          setProjects((current) =>
            current.map((p) => (p.id === projectId ? mapApiProject(res.project, p) : p)),
          )
        }
        const label = res?.invited?.username ? `@${res.invited.username}` : (res?.invited?.name || clean)
        toast('Developer invited', 'success', `${label} now has access to this project.`)
        return { ok: true }
      } catch (err) {
        return { error: err.message }
      }
    },
    [toast],
  )

  const removeCollaborator = useCallback(
    async (projectId, userId) => {
      if (!getAuthToken()) return
      try {
        const res = await projectService.removeCollaborator(projectId, userId)
        if (res?.project) {
          setProjects((current) =>
            current.map((p) => (p.id === projectId ? mapApiProject(res.project, p) : p)),
          )
        }
        toast('Collaborator removed', 'neutral')
      } catch (err) {
        toast('Could not remove collaborator', 'error', err.message)
      }
    },
    [toast],
  )

  const deleteProject = useCallback(
    async (id) => {
      if (getAuthToken()) {
        try {
          await projectService.remove(id)
        } catch (err) {
          toast('Could not delete project', 'error', err.message)
          return false
        }
      }
      setProjects((current) => current.filter((p) => p.id !== id))
      setTasks((current) => current.filter((t) => t.projectId !== id))
      setUpdates((current) => current.filter((u) => u.projectId !== id))
      setMessages((current) => current.filter((m) => m.projectId !== id))
      setSharing((current) => {
        const next = { ...current }
        delete next[id]
        return next
      })
      toast('Project deleted', 'neutral')
      return true
    },
    [toast],
  )

  const addUpdate = useCallback(
    async (values, status) => {
      if (getAuthToken()) {
        try {
          const res = await updateService.create({
            projectId: values.projectId,
            milestoneId: values.milestoneId || null,
            title: values.title.trim(),
            summary: (values.summary || '').trim(),
            completed: values.completed,
            inProgress: values.inProgress,
            blockers: values.blockers,
            status: status === 'published' ? 'Published' : 'Draft',
          })
          const update = mapApiUpdate(
            res.update,
            {
              relatedTaskIds: values.relatedTaskIds,
              githubRefs: values.githubRefs,
              attachments: values.attachments,
            },
            profile?.name ?? 'You',
          )
          setUpdates((current) => [update, ...current.filter((u) => u.id !== update.id)])
          toast(
            status === 'published' ? 'Update published' : 'Draft saved',
            'success',
            status === 'published' ? 'Visible in the client view.' : update.title,
          )
          return update
        } catch (err) {
          toast('Could not save update', 'error', err.message)
          return null
        }
      }
      const now = new Date().toISOString()
      const update = {
        id: `up-${Date.now()}`,
        projectId: values.projectId,
        milestoneId: values.milestoneId ?? '',
        title: values.title.trim(),
        summary: values.summary.trim(),
        completed: values.completed,
        inProgress: values.inProgress,
        blockers: values.blockers,
        relatedTaskIds: values.relatedTaskIds,
        githubRefs: values.githubRefs,
        attachments: values.attachments,
        status,
        author: profile?.name ?? 'You',
        createdAt: now,
        updatedAt: now,
        publishedAt: status === 'published' ? now : null,
      }
      setUpdates((current) => [update, ...current])
      toast(
        status === 'published' ? 'Update published' : 'Draft saved',
        'success',
        status === 'published' ? 'Visible in the mock client view.' : update.title,
      )
      return update
    },
    [profile, toast],
  )

  const editUpdate = useCallback(
    async (id, values, status) => {
      if (getAuthToken()) {
        try {
          const apiPatch = {}
          if (values?.milestoneId !== undefined) apiPatch.milestoneId = values.milestoneId || null
          if (values?.title !== undefined) apiPatch.title = values.title
          if (values?.summary !== undefined) apiPatch.summary = values.summary
          if (values?.completed !== undefined) apiPatch.completed = values.completed
          if (values?.inProgress !== undefined) apiPatch.inProgress = values.inProgress
          if (values?.blockers !== undefined) apiPatch.blockers = values.blockers
          if (status !== undefined) apiPatch.status = status === 'published' ? 'Published' : 'Draft'
          const res = await updateService.update(id, apiPatch)
          setUpdates((current) =>
            current.map((update) =>
              update.id === id ? mapApiUpdate(res.update, { ...update, ...values }, update.author) : update,
            ),
          )
          toast(status === 'published' ? 'Update published' : 'Draft saved', 'success')
          return
        } catch (err) {
          toast('Could not update entry', 'error', err.message)
          return
        }
      }
      setUpdates((current) =>
        current.map((update) =>
          update.id === id
            ? {
                ...update,
                ...values,
                status: status ?? update.status,
                updatedAt: new Date().toISOString(),
                publishedAt:
                  status === 'published' && !update.publishedAt
                    ? new Date().toISOString()
                    : update.publishedAt,
              }
            : update,
        ),
      )
      toast(status === 'published' ? 'Update published' : 'Draft saved', 'success')
    },
    [toast],
  )

  const setShareSettings = useCallback(
    async (projectId, patch) => {
      setSharing((current) => ({
        ...current,
        [projectId]: { ...(current[projectId] ?? {}), ...patch },
      }))
      if (
        getAuthToken() &&
        (patch.enabled !== undefined ||
          patch.revoked !== undefined ||
          patch.viewOnly !== undefined ||
          patch.passcode !== undefined ||
          patch.passcodeValue !== undefined)
      ) {
        const payload = {}
        if (patch.enabled !== undefined || patch.revoked !== undefined) {
          payload.shareEnabled = patch.revoked ? false : Boolean(patch.enabled)
        }
        if (patch.viewOnly !== undefined) {
          payload.shareViewOnly = Boolean(patch.viewOnly)
        }
        if (patch.passcode !== undefined) {
          payload.sharePasscodeEnabled = Boolean(patch.passcode)
        }
        if (patch.passcodeValue !== undefined) {
          payload.sharePasscode = String(patch.passcodeValue || '').trim().toUpperCase()
        }
        try {
          const res = await projectService.update(projectId, payload)
          if (res?.project) {
            setProjects((current) =>
              current.map((p) => (p.id === projectId ? mapApiProject(res.project, p) : p)),
            )
            setSharing((current) => ({
              ...current,
              [projectId]: mapApiSharing(res.project, { ...(current[projectId] ?? {}), ...patch }),
            }))
          }
        } catch (err) {
          toast('Could not update sharing', 'error', err.message)
        }
      }
    },
    [toast],
  )

  useEffect(() => {
    const token = getAuthToken()
    if (!token || !session?.id) return undefined

    const socket = createTuskSocket({ token })

    socket.on('notification:new', (raw) => {
      const notif = mapApiNotification(raw)
      setNotifications((current) => {
        if (current.some((item) => item.id === notif.id)) return current
        return [notif, ...current].slice(0, 50)
      })
      toast(notif.title, notif.tone === 'green' ? 'success' : 'neutral', notif.body)
    })

    socket.on('project:message', ({ message: raw }) => {
      if (!raw) return
      const mapped = mapApiMessage(raw)
      setMessages((current) => (current.some((m) => m.id === mapped.id) ? current : [...current, mapped]))
    })

    socket.on('project:updated', ({ project: raw }) => {
      if (!raw) return
      const pid = toId(raw._id || raw.id)
      setProjects((current) =>
        current.map((p) => (p.id === pid ? mapApiProject(raw, p) : p)),
      )
      setSharing((current) => ({
        ...current,
        [pid]: mapApiSharing(raw, current[pid]),
      }))
    })

    socket.on('project:tasks', ({ action, tasks: rawTasks, taskId, taskIds }) => {
      if (action === 'delete' && (taskId || Array.isArray(taskIds))) {
        const removeSet = new Set([...(Array.isArray(taskIds) ? taskIds.map(String) : []), ...(taskId ? [String(taskId)] : [])])
        setTasks((current) => current.filter((t) => !removeSet.has(t.id)))
        return
      }
      if (!Array.isArray(rawTasks) || !rawTasks.length) return
      setTasks((current) => {
        const byId = new Map(current.map((t) => [t.id, t]))
        for (const doc of rawTasks) {
          const id = toId(doc._id || doc.id)
          byId.set(id, mapApiTask(doc, byId.get(id)))
        }
        return Array.from(byId.values())
      })
    })

    socket.on('project:update', ({ update: raw }) => {
      if (!raw) return
      const id = toId(raw._id || raw.id)
      setUpdates((current) => {
        const exists = current.find((u) => u.id === id)
        const mapped = mapApiUpdate(raw, exists, exists?.author || 'Team')
        if (exists) return current.map((u) => (u.id === id ? mapped : u))
        return [mapped, ...current]
      })
    })

    socket.on('project:autopilot', (payload) => {
      if (!payload?.run) return
      window.dispatchEvent(new CustomEvent('tusk:autopilot-run', { detail: payload }))
      if (payload.run.trigger !== 'manual' && payload.run.status === 'completed') {
        toast('GitHub Autopilot ran', 'success', payload.run.summary)
      }
    })

    socket.on('project:invited', ({ project: raw }) => {
      if (!raw) return
      const mapped = mapApiProject(raw)
      setProjects((current) => (current.some((p) => p.id === mapped.id) ? current : [mapped, ...current]))
      setSharing((current) => ({ ...current, [mapped.id]: mapApiSharing(raw, current[mapped.id]) }))
      socket.emit('join:project', mapped.id)
    })

    return () => {
      socket.disconnect()
    }
  }, [session?.id, toast])

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })))
    if (getAuthToken()) {
      notificationService.markAllRead().catch(() => {})
    }
  }, [])

  const markNotificationRead = useCallback((id) => {
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item)),
    )
    if (getAuthToken()) {
      notificationService.markRead(id).catch(() => {})
    }
  }, [])

  const toggleMilestone = useCallback(
    async (projectId, milestoneId) => {
      if (getAuthToken()) {
        try {
          const res = await projectService.toggleMilestone(projectId, milestoneId)
          setProjects((current) =>
            current.map((project) => (project.id === projectId ? mapApiProject(res.project, project) : project)),
          )
          return
        } catch (err) {
          toast('Could not update milestone', 'error', err.message)
          return
        }
      }
      setProjects((current) =>
        current.map((project) => {
          if (project.id !== projectId) return project
          const list = Array.isArray(project.milestones) ? project.milestones : []
          return {
            ...project,
            milestones: list.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m)),
          }
        }),
      )
    },
    [toast],
  )

  const addMilestone = useCallback(
    async (projectId, label) => {
      const clean = String(label || '').trim()
      if (!projectId || !clean) return null
      if (getAuthToken()) {
        try {
          const res = await projectService.addMilestone(projectId, clean)
          const updated = mapApiProject(res.project, projects.find((p) => p.id === projectId))
          setProjects((current) =>
            current.map((project) => (project.id === projectId ? updated : project)),
          )
          toast('Milestone added', 'success', clean)
          return updated.milestones[updated.milestones.length - 1] ?? null
        } catch (err) {
          toast('Could not add milestone', 'error', err.message)
          return null
        }
      }
      const next = { id: `ms-${Date.now()}-${Math.random().toString(16).slice(2, 5)}`, label: clean, done: false }
      setProjects((current) =>
        current.map((project) => {
          if (project.id !== projectId) return project
          const list = Array.isArray(project.milestones) ? project.milestones : []
          return { ...project, milestones: [...list, next] }
        }),
      )
      toast('Milestone added', 'success', clean)
      return next
    },
    [projects, toast],
  )

  const removeMilestone = useCallback(
    async (projectId, milestoneId) => {
      if (getAuthToken()) {
        try {
          const res = await projectService.removeMilestone(projectId, milestoneId)
          setProjects((current) =>
            current.map((project) => (project.id === projectId ? mapApiProject(res.project, project) : project)),
          )
          setTasks((current) =>
            current.map((task) => (task.milestoneId === milestoneId ? { ...task, milestoneId: '' } : task)),
          )
          setUpdates((current) =>
            current.map((u) => (u.milestoneId === milestoneId ? { ...u, milestoneId: '' } : u)),
          )
          return
        } catch (err) {
          toast('Could not remove milestone', 'error', err.message)
          return
        }
      }
      setProjects((current) =>
        current.map((project) => {
          if (project.id !== projectId) return project
          const list = Array.isArray(project.milestones) ? project.milestones : []
          return { ...project, milestones: list.filter((m) => m.id !== milestoneId) }
        }),
      )
      setTasks((current) =>
        current.map((task) => (task.milestoneId === milestoneId ? { ...task, milestoneId: '' } : task)),
      )
      setUpdates((current) =>
        current.map((u) => (u.milestoneId === milestoneId ? { ...u, milestoneId: '' } : u)),
      )
    },
    [toast],
  )

  const reorderMilestones = useCallback(
    async (projectId, fromId, toId) => {
      if (!projectId || !fromId || !toId || fromId === toId) return
      let orderedIds = null
      setProjects((current) =>
        current.map((project) => {
          if (project.id !== projectId) return project
          const list = Array.isArray(project.milestones) ? [...project.milestones] : []
          const fromIdx = list.findIndex((m) => m.id === fromId)
          const toIdx = list.findIndex((m) => m.id === toId)
          if (fromIdx === -1 || toIdx === -1) return project
          const [moved] = list.splice(fromIdx, 1)
          list.splice(toIdx, 0, moved)
          orderedIds = list.map((m) => m.id)
          return { ...project, milestones: list }
        }),
      )
      if (getAuthToken() && orderedIds?.length) {
        try {
          const res = await projectService.reorderMilestones(projectId, orderedIds)
          if (res?.project) {
            setProjects((current) =>
              current.map((project) => (project.id === projectId ? mapApiProject(res.project, project) : project)),
            )
          }
        } catch (err) {
          toast('Could not save milestone order', 'error', err.message)
        }
      }
    },
    [toast],
  )

  const sendProjectMessage = useCallback(
    async ({ projectId, senderRole, senderName, text }) => {
      const clean = String(text || '').trim()
      if (!projectId || !clean) return null
      if (getAuthToken() && senderRole !== 'client') {
        try {
          const res = await messageService.send(projectId, clean)
          const msg = mapApiMessage(res.message)
          setMessages((current) => (current.some((m) => m.id === msg.id) ? current : [...current, msg]))
          return msg
        } catch (err) {
          toast('Could not send message', 'error', err.message)
          return null
        }
      }
      const msg = {
        id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        projectId,
        senderRole: senderRole === 'client' ? 'client' : 'developer',
        senderName: senderName || (senderRole === 'client' ? 'Client' : 'Developer'),
        text: clean,
        createdAt: new Date().toISOString(),
      }
      setMessages((current) => [...current, msg])
      if (msg.senderRole === 'client') {
        setNotifications((current) => [
          {
            id: `notif-${Date.now()}`,
            title: `New message from ${msg.senderName}`,
            body: clean.slice(0, 90),
            time: 'Just now',
            tone: 'blue',
            href: `/projects/${projectId}/chat`,
            read: false,
          },
          ...current,
        ])
      }
      return msg
    },
    [toast],
  )

  const value = useMemo(
    () => ({
      session,
      authLoading,
      aiUsage,
      setAiUsage,
      aiModules,
      updateAiModules,
      mailStatus,
      isAuthenticated: Boolean(session?.email && profile),
      isAdmin: session?.role === 'admin' || normalizeEmail(session?.email) === ADMIN_EMAIL,
      allAccounts,
      allPurchases,
      allBugReports,
      adminLog,
      purchasePlan,
      markUserPaid,
      setPurchaseStatus,
      deletePurchase,
      deleteUserAccount,
      submitBugReport,
      setBugReportStatus,
      updateBugReport,
      deleteBugReport,
      refreshAdminData,
      refreshWorkspace,
      register,
      login,
      socialLogin,
      logout,
      projects,
      tasks,
      updates,
      sharing,
      notifications,
      messages,
      toasts,
      profile,
      preferences,
      theme,
      hasPaidPlan,
      setTheme: setThemeState,
      setProfile,
      setPreferences,
      toast,
      dismissToast,
      createTask,
      updateTask,
      deleteTask,
      deleteTasks,
      undoDeleteTask,
      createProject,
      updateProjectRepo,
      updateProjectClientEmail,
      saveUsername,
      pinUnlocked,
      savePasscode,
      verifyPasscode,
      removePasscode,
      inviteCollaborator,
      removeCollaborator,
      deleteProject,
      addUpdate,
      editUpdate,
      setShareSettings,
      markAllNotificationsRead,
      markNotificationRead,
      toggleMilestone,
      addMilestone,
      removeMilestone,
      reorderMilestones,
      addTasksToMilestone,
      sendProjectMessage,
    }),
    [
      session,
      authLoading,
      aiUsage,
      aiModules,
      updateAiModules,
      mailStatus,
      profile,
      allAccounts,
      allPurchases,
      allBugReports,
      adminLog,
      purchasePlan,
      markUserPaid,
      setPurchaseStatus,
      deletePurchase,
      deleteUserAccount,
      submitBugReport,
      setBugReportStatus,
      updateBugReport,
      deleteBugReport,
      refreshAdminData,
      refreshWorkspace,
      register,
      login,
      socialLogin,
      logout,
      projects,
      tasks,
      updates,
      sharing,
      notifications,
      messages,
      toasts,
      preferences,
      theme,
      hasPaidPlan,
      toast,
      dismissToast,
      createTask,
      updateTask,
      deleteTask,
      deleteTasks,
      undoDeleteTask,
      createProject,
      updateProjectRepo,
      updateProjectClientEmail,
      saveUsername,
      pinUnlocked,
      savePasscode,
      verifyPasscode,
      removePasscode,
      inviteCollaborator,
      removeCollaborator,
      deleteProject,
      addUpdate,
      editUpdate,
      setShareSettings,
      markAllNotificationsRead,
      markNotificationRead,
      toggleMilestone,
      addMilestone,
      removeMilestone,
      reorderMilestones,
      addTasksToMilestone,
      sendProjectMessage,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

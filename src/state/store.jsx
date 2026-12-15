import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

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
  const timers = useRef(new Map())
  const hydratedFor = useRef(null)

  const hasPaidPlan = useMemo(() => {
    const email = normalizeEmail(session?.email)
    if (!email) return false
    return allPurchases.some((p) => normalizeEmail(p.email) === email && p.status === 'paid')
  }, [allPurchases, session?.email])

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
    ({ method = 'GCash' } = {}) => {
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
      // mark the user's account as a buyer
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
    ({ subject, details } = {}) => {
      const cleanSubject = String(subject || '').trim()
      const cleanDetails = String(details || '').trim()
      if (!cleanSubject) return { error: 'Write a short subject for the problem.' }
      if (cleanDetails.length < 10) return { error: 'Write a few more details about the problem.' }
      const report = {
        id: `bug-${Date.now()}`,
        name: profile?.name || session?.name || 'User',
        email: normalizeEmail(session?.email || profile?.email),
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
    (id, status) => {
      const next = readBugReports().map((b) => (b.id === id ? { ...b, status } : b))
      writeJSON(BUGS_KEY, next)
      logAdminAction('Changed bug status', `${id} → ${status}`)
      refreshAdminData()
      toast('Bug report updated', 'success', status)
    },
    [refreshAdminData, toast, logAdminAction],
  )

  const updateBugReport = useCallback(
    (id, patch) => {
      const next = readBugReports().map((b) => (b.id === id ? { ...b, ...patch } : b))
      writeJSON(BUGS_KEY, next)
      logAdminAction('Updated bug report', id)
      refreshAdminData()
    },
    [refreshAdminData, logAdminAction],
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

  useEffect(() => {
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
    ({ name, email, password, agreed }) => {
      if (!agreed) return { error: 'Please read and agree to the Terms and Privacy Policy first.' }
      const cleanName = name.trim()
      const cleanEmail = normalizeEmail(email)
      if (!cleanName) return { error: 'Enter your name.' }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { error: 'Enter a valid email address.' }
      if (!password || password.length < 6) return { error: 'Use at least 6 characters for the password.' }
      const accounts = readJSON(ACCOUNTS_KEY, [])
      if (accounts.some((item) => normalizeEmail(item.email) === cleanEmail)) {
        return { error: 'An account with this email already exists. Try login instead.' }
      }
      const account = {
        email: cleanEmail,
        password,
        createdAt: new Date().toISOString(),
        profile: {
          name: cleanName,
          email: cleanEmail,
          role: 'Developer',
          location: '',
          timezone: 'Europe/Lisbon · GMT+0',
        },
        preferences: {
          compactSidebar: false,
          weekStartsMonday: true,
          emailDigest: true,
          taskAlerts: true,
          clientUpdates: true,
          weeklySummary: false,
        },
        theme: 'system',
      }
      writeJSON(ACCOUNTS_KEY, [...accounts, account])
      const data = readJSON(workspaceKey(cleanEmail), null)
      if (!data) writeJSON(workspaceKey(cleanEmail), emptyWorkspace())
      persistSession(account)
      refreshAdminData()
      toast('Account created', 'success', `Welcome, ${cleanName.split(' ')[0]}. Your workspace is empty and ready.`)
      return { account }
    },
    [persistSession, toast],
  )

  const login = useCallback(
    ({ email, password }) => {
      const cleanEmail = normalizeEmail(email)
      const accounts = readJSON(ACCOUNTS_KEY, [])
      const account = accounts.find((item) => normalizeEmail(item.email) === cleanEmail)
      if (!account) return { error: 'No account found for this email. Register first.' }
      if (account.password !== password) return { error: 'Incorrect password. Try again.' }
      persistSession(account)
      refreshAdminData()
      toast('Welcome back', 'success', account.profile.name)
      return { account }
    },
    [persistSession, toast],
  )

  const socialLogin = useCallback(
    (provider) => {
      if (provider !== 'google') return { error: 'Use Google or email to sign in.' }
      const identity = { name: 'Hanz Christian Angelo G', email: 'hanzhmagbal@gmail.com' }
      const accounts = readJSON(ACCOUNTS_KEY, [])
      let account = accounts.find((item) => normalizeEmail(item.email) === identity.email)
      if (!account) {
        account = {
          email: identity.email,
          password: '',
          social: provider,
          createdAt: new Date().toISOString(),
          profile: {
            name: identity.name,
            email: identity.email,
            role: 'Developer',
            location: '',
            timezone: 'Europe/Lisbon · GMT+0',
          },
          preferences: {
            compactSidebar: false,
            weekStartsMonday: true,
            emailDigest: true,
            taskAlerts: true,
            clientUpdates: true,
            weeklySummary: false,
          },
          theme: 'system',
        }
        writeJSON(ACCOUNTS_KEY, [...accounts, account])
      }
      if (!readJSON(workspaceKey(identity.email), null)) writeJSON(workspaceKey(identity.email), emptyWorkspace())
      persistSession(account)
      refreshAdminData()
      toast('Signed in with Google (mock)', 'success', account.profile.name)
      return { account }
    },
    [persistSession, toast],
  )

  const logout = useCallback(() => {
    writeJSON(SESSION_KEY, null)
    setSession(null)
    setProfile(null)
    hydratedFor.current = null
  }, [])

  const createTask = useCallback(
    (values) => {
      const task = {
        id: `t-${Date.now()}`,
        projectId: values.projectId,
        milestoneId: values.milestoneId ?? '',
        title: values.title.trim(),
        description: values.description.trim(),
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
    ({ projectId, milestoneId, titles }) => {
      const clean = (Array.isArray(titles) ? titles : [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
      if (!projectId || !milestoneId || clean.length === 0) return []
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
    (id, patch, { silent = true } = {}) => {
      setTasks((current) =>
        current.map((task) => (task.id === id ? { ...task, ...patch } : task)),
      )
      if (!silent) toast('Task updated', 'success')
    },
    [toast],
  )

  const deleteTask = useCallback(
    (id) => {
      setTasks((current) => current.filter((task) => task.id !== id))
      toast('Task deleted', 'neutral')
    },
    [toast],
  )

  const createProject = useCallback(
    (values) => {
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

  const addUpdate = useCallback(
    (values, status) => {
      const now = new Date().toISOString()
      const update = {
        id: `up-${Date.now()}`,
        projectId: values.projectId,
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
    (id, values, status) => {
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

  const setShareSettings = useCallback((projectId, patch) => {
    setSharing((current) => ({
      ...current,
      [projectId]: { ...(current[projectId] ?? {}), ...patch },
    }))
  }, [])

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })))
  }, [])

  const markNotificationRead = useCallback((id) => {
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item)),
    )
  }, [])

  const toggleMilestone = useCallback((projectId, milestoneId) => {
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
  }, [])

  const addMilestone = useCallback((projectId, label) => {
    const clean = String(label || '').trim()
    if (!projectId || !clean) return null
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
  }, [toast])

  const removeMilestone = useCallback((projectId, milestoneId) => {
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
  }, [])

  const sendProjectMessage = useCallback(({ projectId, senderRole, senderName, text }) => {
    const clean = String(text || '').trim()
    if (!projectId || !clean) return null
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
  }, [])

  const value = useMemo(
    () => ({
      session,
      isAuthenticated: Boolean(session?.email && profile),
      isAdmin: normalizeEmail(session?.email) === ADMIN_EMAIL,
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
      createProject,
      addUpdate,
      editUpdate,
      setShareSettings,
      markAllNotificationsRead,
      markNotificationRead,
      toggleMilestone,
      addMilestone,
      removeMilestone,
      addTasksToMilestone,
      sendProjectMessage,
    }),
    [
      session,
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
      toast,
      dismissToast,
      createTask,
      updateTask,
      deleteTask,
      createProject,
      addUpdate,
      editUpdate,
      setShareSettings,
      markAllNotificationsRead,
      markNotificationRead,
      toggleMilestone,
      addMilestone,
      removeMilestone,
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

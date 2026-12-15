import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const AppContext = createContext(null)

const THEME_KEY = 'tusk-theme'
const ACCOUNTS_KEY = 'tusk-accounts'
const SESSION_KEY = 'tusk-session'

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
  const timers = useRef(new Map())
  const hydratedFor = useRef(null)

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
    [projects, toast],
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
      sendProjectMessage,
    }),
    [
      session,
      profile,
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

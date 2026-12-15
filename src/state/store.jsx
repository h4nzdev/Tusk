import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  notificationsSeed,
  projectsSeed,
  sharingSeed,
  tasksSeed,
  updatesSeed,
} from '../data/mock'

const AppContext = createContext(null)

const THEME_KEY = 'tusk-theme'

export function AppProvider({ children }) {
  const [projects, setProjects] = useState(projectsSeed)
  const [tasks, setTasks] = useState(tasksSeed)
  const [updates, setUpdates] = useState(updatesSeed)
  const [sharing, setSharing] = useState(sharingSeed)
  const [notifications, setNotifications] = useState(notificationsSeed)
  const [toasts, setToasts] = useState([])
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'system'
    } catch {
      return 'system'
    }
  })
  const [profile, setProfile] = useState({
    name: 'Maya Okafor',
    email: 'maya@tusk.dev',
    role: 'Full-stack developer',
    location: 'Lisbon, Portugal',
    timezone: 'Europe/Lisbon · GMT+0',
  })
  const [preferences, setPreferences] = useState({
    compactSidebar: false,
    weekStartsMonday: true,
    emailDigest: true,
    taskAlerts: true,
    clientUpdates: true,
    weeklySummary: false,
  })
  const timers = useRef(new Map())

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
      setToasts((current) => current.filter((item) => item.id !== id))
      timers.current.delete(id)
    }, 3600)
    timers.current.set(id, timer)
  }, [])

  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((current) => current.filter((item) => item.id !== id))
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
      const id = values.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 24) || `project-${Date.now()}`
      const project = {
        id,
        name: values.name.trim(),
        client: values.client.trim(),
        description: values.description.trim(),
        status: 'Planning',
        health: 'on-track',
        accent: 'indigo',
        repo: values.repo
          ? { name: values.repo, branch: 'main', connected: true, lastSynced: 'Sample data' }
          : { name: null, branch: null, connected: false, lastSynced: null },
        shared: false,
        sharedWith: null,
        startDate: 'Today',
        dueDate: values.dueDate || 'Not set',
        progress: 0,
        lastActivity: 'Just now',
        notes: '',
      }
      setProjects((current) => [project, ...current])
      toast('Project created', 'success', project.name)
      return project
    },
    [toast],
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
        author: profile.name,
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
    [profile.name, toast],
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

  const value = useMemo(
    () => ({
      projects,
      tasks,
      updates,
      sharing,
      notifications,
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
    }),
    [
      projects,
      tasks,
      updates,
      sharing,
      notifications,
      toasts,
      profile,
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
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

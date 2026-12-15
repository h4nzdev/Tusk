import { taskStatuses } from '../data/mock'

export { taskStatuses }

export const STATUS_TONE = {
  'To do': 'gray',
  'In progress': 'blue',
  'In review': 'purple',
  Completed: 'green',
}

export const PRIORITY_TONE = {
  Low: 'gray',
  Medium: 'blue',
  High: 'orange',
  Urgent: 'red',
}

export const PROJECT_TONE = {
  Planning: 'gray',
  'In progress': 'blue',
  'In review': 'purple',
  Paused: 'orange',
  Completed: 'green',
}

export function tasksForProject(tasks, projectId) {
  return tasks.filter((task) => task.projectId === projectId)
}

export function taskStats(tasks) {
  const total = tasks.length
  const completed = tasks.filter((t) => t.status === 'Completed').length
  const inProgress = tasks.filter((t) => t.status === 'In progress').length
  const inReview = tasks.filter((t) => t.status === 'In review').length
  const todo = tasks.filter((t) => t.status === 'To do').length
  return {
    total,
    completed,
    inProgress,
    inReview,
    todo,
    percent: total ? Math.round((completed / total) * 100) : 0,
  }
}

export function projectProgress(tasks, project) {
  const stats = taskStats(tasksForProject(tasks, project.id))
  return stats.total ? stats.percent : project.progress ?? 0
}

export function initialsForName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function assignee(id, profile) {
  if (id && profile && (id === 'me' || id === profile.email || id === profile.id)) {
    return { id, name: profile.name, initials: initialsForName(profile.name), tone: 'blue' }
  }
  return { id: id ?? 'unassigned', name: 'Unassigned', initials: '—', tone: 'gray' }
}

export function today() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export function dueDate(iso) {
  if (!iso) return null
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function isOverdue(iso, status) {
  if (!iso || status === 'Completed') return false
  return dueDate(iso) < today()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDue(iso) {
  const date = dueDate(iso)
  if (!date) return 'No date'
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

export function formatDate(value, { withYear = false } = {}) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`
  return withYear ? `${base} ${date.getFullYear()}` : base
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${formatDate(value)} · ${hours}:${minutes}`
}

export function relativeDays(iso) {
  const date = dueDate(iso)
  if (!date) return null
  const diff = Math.round((date - today()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff < 0) return `${Math.abs(diff)}d overdue`
  return `in ${diff}d`
}

export function dueState(task) {
  if (task.status === 'Completed') return { label: `Completed ${formatDue(task.due)}`, tone: 'green' }
  if (isOverdue(task.due, task.status)) return { label: `${relativeDays(task.due)}`, tone: 'red' }
  return { label: formatDue(task.due), tone: 'gray' }
}

export function sortByDue(tasks) {
  return [...tasks].sort((a, b) => String(a.due).localeCompare(String(b.due)))
}

export function openTasks(tasks) {
  return tasks.filter((task) => task.status !== 'Completed')
}

export function projectsNeedingAttention(projects, tasks) {
  return projects
    .map((project) => {
      const projectTaskItems = tasksForProject(tasks, project.id)
      const overdue = projectTaskItems.filter((t) => isOverdue(t.due, t.status))
      const blocked = project.health === 'blocked' || project.health === 'at-risk'
      return { project, overdue, blocked, score: overdue.length * 2 + (blocked ? 3 : 0) }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
}

export function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function projectById(projects, id) {
  return projects.find((project) => project.id === id)
}

export function updateTotals(updates) {
  return {
    published: updates.filter((u) => u.status === 'published').length,
    drafts: updates.filter((u) => u.status === 'draft').length,
  }
}

const DAY_MS = 86_400_000

export function daysBetween(value, now = new Date()) {
  if (!value) return null
  const ms = new Date(value).getTime()
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.floor((now.getTime() - ms) / DAY_MS))
}

function isTaskDone(task) {
  return task?.status === 'Completed' || task?.status === 'Done'
}

function isTaskOverdue(task, now) {
  if (!task?.due || isTaskDone(task)) return false
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dueMs = new Date(`${String(task.due).slice(0, 10)}T00:00:00`).getTime()
  return Number.isFinite(dueMs) && dueMs < startOfToday
}

function formatDayCount(days) {
  if (days === null || days === undefined) return 'Unknown'
  if (days === 0) return 'today'
  if (days === 1) return '1 day ago'
  return `${days} days ago`
}

function projectPercent(project, projectTasks) {
  const milestones = Array.isArray(project?.milestones) ? project.milestones : []
  if (milestones.length > 0) {
    const done = milestones.filter((m) => m.done).length
    return Math.round((done / milestones.length) * 100)
  }
  if (projectTasks.length > 0) {
    const done = projectTasks.filter(isTaskDone).length
    return Math.round((done / projectTasks.length) * 100)
  }
  return Number(project?.progress || 0)
}

function latestPublishedUpdateFor(projectId, updates) {
  let latest = null
  let latestMs = -1
  for (const u of updates) {
    if (u.projectId !== projectId) continue
    if (String(u.status || '').toLowerCase() !== 'published') continue
    const ts = new Date(u.publishedAt || u.updatedAt || u.createdAt || 0).getTime()
    if (Number.isFinite(ts) && ts > latestMs) {
      latestMs = ts
      latest = u
    }
  }
  return latest
}

export function detectContext({
  path = '/overview',
  segments = [],
  query = {},
  projects = [],
  tasks = [],
  updates = [],
  now = new Date(),
}) {
  const [root, second, third, fourth] = segments

  // 1. Inside a specific task
  if ((root === 'projects' && second && third === 'tasks' && fourth) || (root === 'tasks' && second)) {
    const taskId = root === 'projects' ? fourth : second
    const task = tasks.find((t) => t.id === taskId) || null
    const project = task ? projects.find((p) => p.id === task.projectId) : projects.find((p) => p.id === second)
    const overdue = task ? isTaskOverdue(task, now) : false
    return {
      mode: 'task',
      modeLabel: 'Focused on task',
      tone: overdue ? 'orange' : 'blue',
      headline: task
        ? `Working on "${task.title}" (${task.status} · ${task.priority} priority)${project ? ` in ${project.name}` : ''}.`
        : 'Viewing task details.',
      suggestion: overdue
        ? `This task is past due (${task.due}). Finish it or reschedule the due date so your timeline stays accurate.`
        : task && isTaskDone(task)
          ? 'This task is marked Completed — consider adding it to a client progress update.'
          : 'Break big tasks into milestones or link commits via Autopilot to auto-complete them.',
      action: project ? { label: `Open ${project.name}`, to: `/projects/${project.id}` } : { label: 'All tasks', to: '/tasks' },
      activeProject: project || null,
    }
  }

  // 2. Currently opening & working on a specific project
  if (root === 'projects' && second && second !== 'new') {
    const project = projects.find((p) => p.id === second) || null
    if (project) {
      const tab = query.tab || third || 'overview'
      const pTasks = tasks.filter((t) => t.projectId === project.id)
      const openCount = pTasks.filter((t) => !isTaskDone(t)).length
      const overdueCount = pTasks.filter((t) => isTaskOverdue(t, now)).length
      const pct = projectPercent(project, pTasks)
      const latestPub = latestPublishedUpdateFor(project.id, updates)
      const refDate = latestPub?.publishedAt || latestPub?.updatedAt || project.startDate
      const daysQuiet = daysBetween(refDate, now)
      const drafts = updates.filter((u) => u.projectId === project.id && String(u.status || '').toLowerCase() === 'draft')

      let suggestion = `Milestone progress is ${pct}%. Keep tasks updated so the Roadmap and Client Portal stay in sync.`
      let action = { label: 'New client update', to: `/updates/new?project=${project.id}` }

      if (overdueCount > 0) {
        suggestion = `${overdueCount} task${overdueCount === 1 ? ' is' : 's are'} overdue in ${project.name}. Clear those first before starting new work.`
        action = { label: 'View project tasks', to: `/tasks?project=${project.id}` }
      } else if (drafts.length > 0) {
        suggestion = `You have ${drafts.length} unpublished draft update${drafts.length === 1 ? '' : 's'} ready for ${project.client || 'your client'}.`
        action = { label: 'Review draft', to: `/updates/${drafts[0].id}/edit` }
      } else if (daysQuiet !== null && daysQuiet >= 5 && project.status !== 'Done') {
        suggestion = latestPub
          ? `It has been ${daysQuiet} days since your last published update on ${project.name}. Send a quick recap so the client stays in the loop.`
          : `${project.name} has no published client update yet (${daysQuiet} days old). Publish an initial status update.`
      } else if (!project.repo?.connected) {
        suggestion = 'No GitHub repo linked yet — link one to unlock GitHub Activity and Push Autopilot.'
        action = { label: 'Link GitHub repo', to: `/projects/${project.id}/github` }
      }

      return {
        mode: 'project',
        modeLabel: `Working on ${project.name} · ${tab}`,
        tone: overdueCount > 0 ? 'orange' : 'green',
        headline: `Currently working on ${project.name} (${pct}% progress · ${openCount} open task${openCount === 1 ? '' : 's'}${overdueCount ? `, ${overdueCount} overdue` : ''}).`,
        suggestion,
        action,
        activeProject: project,
      }
    }
  }

  // 3. Tasks page: Board (Grid) mode vs List mode
  if (root === 'tasks') {
    const isBoard = query.view === 'board'
    const open = tasks.filter((t) => !isTaskDone(t))
    const inProg = open.filter((t) => t.status === 'In progress').length
    const overdueCount = open.filter((t) => isTaskOverdue(t, now)).length
    return {
      mode: isBoard ? 'board' : 'list',
      modeLabel: isBoard ? 'Tasks · Board / Grid mode' : 'Tasks · List mode',
      tone: overdueCount > 0 ? 'orange' : 'blue',
      headline: isBoard
        ? `You're in Board / Grid mode with ${open.length} open task${open.length === 1 ? '' : 's'} (${inProg} in progress${overdueCount ? `, ${overdueCount} overdue` : ''}).`
        : `You're in List mode with ${open.length} open task${open.length === 1 ? '' : 's'} (${inProg} in progress${overdueCount ? `, ${overdueCount} overdue` : ''}).`,
      suggestion: isBoard
        ? 'Drag cards across status columns or zoom/pan the whiteboard. Switch to List mode if you want to bulk-delete or filter quickly.'
        : 'List mode is great for scanning due dates and bulk actions. Switch to Board / Grid mode to drag tasks visually across columns.',
      action: isBoard
        ? { label: 'Switch to List mode', to: '/tasks?view=list' }
        : { label: 'Switch to Board / Grid', to: '/tasks?view=board' },
      activeProject: null,
    }
  }

  // 4. Projects page: Grid mode
  if (root === 'projects') {
    const activeCount = projects.filter((p) => p.status !== 'Done').length
    return {
      mode: 'grid',
      modeLabel: 'Projects · Grid mode',
      tone: 'blue',
      headline: `You're browsing Projects in Grid mode (${projects.length} total · ${activeCount} active).`,
      suggestion:
        projects.length === 0
          ? 'Create your first project or import one from GitHub to start tracking milestones and tasks.'
          : 'Click any project card to open its workspace, check milestone progress, or run GitHub Autopilot.',
      action: { label: 'New project', to: '/projects/new' },
      activeProject: null,
    }
  }

  // 5. Roadmap Mind Map mode
  if (root === 'roadmap') {
    const totalMs = projects.reduce((sum, p) => sum + (p.milestones?.length || 0), 0)
    const doneMs = projects.reduce((sum, p) => sum + (p.milestones || []).filter((m) => m.done).length, 0)
    return {
      mode: 'mindmap',
      modeLabel: 'Roadmap · Mind Map mode',
      tone: 'purple',
      headline: `You're in Roadmap Mind Map mode (${doneMs}/${totalMs} milestones completed across ${projects.length} project${projects.length === 1 ? '' : 's'}).`,
      suggestion: 'Click any milestone node to inspect linked tasks, check it off, or jump into a release.',
      action: projects[0] ? { label: `Open ${projects[0].name}`, to: `/projects/${projects[0].id}` } : null,
      activeProject: null,
    }
  }

  // 6. Automations Visual Studio
  if (root === 'automations') {
    return {
      mode: 'automations',
      modeLabel: 'Automations · Visual workflows',
      tone: 'purple',
      headline: 'You’re in Automations previewing visual node workflows.',
      suggestion: 'Click any workflow card to open the full-screen canvas, or open a project’s Autopilot tab for live GitHub push automation.',
      action: projects[0] ? { label: 'Open live Autopilot', to: `/projects/${projects[0].id}/autopilot` } : null,
      activeProject: null,
    }
  }

  // 7. Updates / GitHub / Sharing / Overview fallback
  if (root === 'updates') {
    const drafts = updates.filter((u) => String(u.status || '').toLowerCase() === 'draft').length
    return {
      mode: 'updates',
      modeLabel: 'Client Updates',
      tone: drafts > 0 ? 'orange' : 'green',
      headline: `Viewing Client Updates (${updates.length} total · ${drafts} draft${drafts === 1 ? '' : 's'}).`,
      suggestion: drafts > 0 ? `Publish your ${drafts} draft update${drafts === 1 ? '' : 's'} so clients see recent progress.` : 'All client updates are published and up to date.',
      action: { label: 'Write new update', to: '/updates/new' },
      activeProject: null,
    }
  }

  if (root === 'github') {
    const linked = projects.filter((p) => p.repo?.connected).length
    return {
      mode: 'github',
      modeLabel: 'GitHub Activity',
      tone: 'blue',
      headline: `Monitoring GitHub Activity across ${linked} linked repositor${linked === 1 ? 'y' : 'ies'}.`,
      suggestion: linked > 0 ? 'Turn on Autopilot inside any linked project to auto-complete tasks from pushes.' : 'Link a GitHub repo to a project to stream live commits and PRs.',
      action: projects[0] ? { label: 'Open Autopilot', to: `/projects/${projects[0].id}/autopilot` } : null,
      activeProject: null,
    }
  }

  return {
    mode: root || 'overview',
    modeLabel: path === '/' || root === 'overview' ? 'Workspace Overview' : `Viewing /${root || 'overview'}`,
    tone: 'blue',
    headline: `Workspace snapshot across ${projects.length} project${projects.length === 1 ? '' : 's'} and ${tasks.length} task${tasks.length === 1 ? '' : 's'}.`,
    suggestion: 'Review the prioritized findings below to catch overdue work or quiet client projects right away.',
    action: { label: 'View tasks board', to: '/tasks?view=board' },
    activeProject: null,
  }
}

export function analyzeWorkspace({
  projects = [],
  tasks = [],
  updates = [],
  messages = [],
  path = '/overview',
  segments = [],
  query = {},
  now = new Date(),
}) {
  const context = detectContext({ path, segments, query, projects, tasks, updates, now })

  const openTasks = tasks.filter((t) => !isTaskDone(t))
  const completedTasks = tasks.filter(isTaskDone)
  const overdueTasks = openTasks.filter((t) => isTaskOverdue(t, now))
  const draftUpdates = updates.filter((u) => String(u.status || '').toLowerCase() === 'draft')
  const activeProjects = projects.filter((p) => p.status !== 'Done')

  const insights = []
  const projectBreakdown = []
  let staleProjectsCount = 0
  let unclosedMilestonesCount = 0
  let pendingClientReplies = 0

  for (const project of projects) {
    const pTasks = tasks.filter((t) => t.projectId === project.id)
    const pOpen = pTasks.filter((t) => !isTaskDone(t))
    const pOverdue = pOpen.filter((t) => isTaskOverdue(t, now))
    const latestPub = latestPublishedUpdateFor(project.id, updates)
    const refIso = latestPub?.publishedAt || latestPub?.updatedAt || project.startDate
    const daysSinceUpdate = daysBetween(refIso, now)
    const isActive = project.status !== 'Done'
    const isStale = isActive && daysSinceUpdate !== null && daysSinceUpdate >= 5

    if (isStale) {
      staleProjectsCount += 1
      insights.push({
        id: `stale-${project.id}`,
        severity: daysSinceUpdate >= 10 ? 'high' : 'medium',
        category: 'Client update gap',
        title: `${project.name}: no client update for ${daysSinceUpdate} day${daysSinceUpdate === 1 ? '' : 's'}`,
        message: latestPub
          ? `Last published update ("${latestPub.title}") was ${formatDayCount(daysSinceUpdate)}.`
          : `No client update has been published yet since this project started (${formatDayCount(daysSinceUpdate)}).`,
        actionLabel: 'Draft update',
        actionTo: `/updates/new?project=${project.id}`,
      })
    }

    // Check milestones where all linked tasks are done, but milestone itself isn't checked off yet
    const milestones = Array.isArray(project.milestones) ? project.milestones : []
    for (const ms of milestones) {
      if (ms.done) continue
      const linked = pTasks.filter((t) => t.milestoneId === ms.id)
      if (linked.length > 0 && linked.every(isTaskDone)) {
        unclosedMilestonesCount += 1
        insights.push({
          id: `ms-ready-${project.id}-${ms.id}`,
          severity: 'info',
          category: 'Milestone ready',
          title: `Check off "${ms.label}" in ${project.name}`,
          message: `All ${linked.length} linked task${linked.length === 1 ? '' : 's'} are completed, but the milestone is still unchecked.`,
          actionLabel: 'Open project',
          actionTo: `/projects/${project.id}`,
        })
      }
    }

    // Check if the latest chat message on this project is from the client (unanswered)
    const pMsgs = messages
      .filter((m) => m.projectId === project.id)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    if (pMsgs[0]?.senderRole === 'client') {
      pendingClientReplies += 1
      const msgDays = daysBetween(pMsgs[0].createdAt, now)
      insights.push({
        id: `reply-${project.id}`,
        severity: msgDays !== null && msgDays >= 2 ? 'high' : 'medium',
        category: 'Client waiting',
        title: `${pMsgs[0].senderName || project.client || 'Client'} is waiting for a reply`,
        message: `Latest message on ${project.name} (${formatDayCount(msgDays)}): "${String(pMsgs[0].text || '').slice(0, 72)}"`,
        actionLabel: 'Reply in chat',
        actionTo: `/projects/${project.id}/chat`,
      })
    }

    projectBreakdown.push({
      id: project.id,
      name: project.name,
      status: project.status,
      progress: projectPercent(project, pTasks),
      openTasks: pOpen.length,
      overdueTasks: pOverdue.length,
      daysSinceUpdate,
      hasPublishedUpdate: Boolean(latestPub),
      lastUpdateLabel: latestPub
        ? `Updated ${formatDayCount(daysSinceUpdate)}`
        : daysSinceUpdate !== null
          ? `No updates · ${daysSinceUpdate}d`
          : 'No updates yet',
      tone: pOverdue.length > 0 || (isStale && daysSinceUpdate >= 10) ? 'orange' : isStale ? 'gray' : 'green',
    })
  }

  if (overdueTasks.length > 0) {
    const oldestDays = Math.max(...overdueTasks.map((t) => daysBetween(`${String(t.due).slice(0, 10)}T00:00:00`, now) || 1))
    insights.unshift({
      id: 'overdue-summary',
      severity: 'high',
      category: 'Overdue tasks',
      title: `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'} need attention`,
      message: `Oldest is ${oldestDays} day${oldestDays === 1 ? '' : 's'} past due: "${overdueTasks[0].title}"${overdueTasks.length > 1 ? ` and ${overdueTasks.length - 1} more.` : '.'}`,
      actionLabel: 'Review overdue',
      actionTo: '/tasks?view=list',
    })
  }

  if (draftUpdates.length > 0) {
    insights.push({
      id: 'draft-updates',
      severity: 'info',
      category: 'Unpublished drafts',
      title: `${draftUpdates.length} draft update${draftUpdates.length === 1 ? '' : 's'} waiting to publish`,
      message: `Clients only see Published updates. Review "${draftUpdates[0].title}" when ready.`,
      actionLabel: 'Open drafts',
      actionTo: `/updates/${draftUpdates[0].id}/edit`,
    })
  }

  const order = { high: 0, medium: 1, info: 2, good: 3 }
  insights.sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9))

  if (insights.length === 0) {
    insights.push({
      id: 'all-healthy',
      severity: 'good',
      category: 'All clear',
      title: 'Everything is on track',
      message:
        projects.length === 0
          ? 'Create your first project to start receiving live health and inactivity insights.'
          : 'No overdue tasks, no unanswered client messages, and your project updates are fresh.',
      actionLabel: projects.length ? 'View overview' : 'Create project',
      actionTo: projects.length ? '/overview' : '/projects/new',
    })
  }

  // Deterministic health score (starts at 100, deducts accurately for real risks)
  let score = 100
  score -= Math.min(35, overdueTasks.length * 10)
  score -= Math.min(25, staleProjectsCount * 10)
  score -= Math.min(20, pendingClientReplies * 10)
  score -= Math.min(10, draftUpdates.length * 3)
  score -= Math.min(10, unclosedMilestonesCount * 4)
  const healthScore = Math.max(15, Math.min(100, score))
  const healthLabel = healthScore >= 80 ? 'Healthy' : healthScore >= 55 ? 'Needs attention' : 'At risk'
  const healthTone = healthScore >= 80 ? 'green' : healthScore >= 55 ? 'orange' : 'red'

  return {
    context,
    healthScore,
    healthLabel,
    healthTone,
    alertCount: insights.filter((i) => i.severity === 'high' || i.severity === 'medium').length,
    stats: {
      totalProjects: projects.length,
      activeProjects: activeProjects.length,
      openTasks: openTasks.length,
      completedTasks: completedTasks.length,
      overdueCount: overdueTasks.length,
      draftUpdates: draftUpdates.length,
      staleProjectsCount,
      unclosedMilestonesCount,
      pendingClientReplies,
    },
    insights,
    projectBreakdown,
  }
}

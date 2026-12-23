const PRIORITIES = ['High', 'Medium', 'Low'];
const DONE_STATUSES = new Set(['Completed', 'Done']);

export function normalizePriority(value) {
  if (typeof value !== 'string') return 'Medium';
  const clean = value.trim().toLowerCase();
  return PRIORITIES.find((priority) => priority.toLowerCase() === clean) || 'Medium';
}

function toId(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value.$oid) return String(value.$oid);
  return String(value);
}

function isDone(status) {
  return DONE_STATUSES.has(String(status || ''));
}

function startOfDay(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function parseDate(value) {
  if (!value) return null;
  const raw = value instanceof Date ? value : String(value);
  if (raw instanceof Date) {
    return Number.isFinite(raw.getTime()) ? raw : null;
  }
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) ? `${raw.trim()}T00:00:00` : raw;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? date : null;
}

function isOverdue(task, now) {
  if (isDone(task?.status)) return false;
  const due = parseDate(task?.dueDate ?? task?.due);
  if (!due) return false;
  return due.getTime() < startOfDay(now);
}

function toIsoDay(value) {
  const date = parseDate(value);
  if (!date) return null;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function computeProgress(project, tasks) {
  const milestones = Array.isArray(project?.milestones) ? project.milestones : [];
  if (milestones.length > 0) {
    const done = milestones.filter((m) => m.done).length;
    return Math.round((done / milestones.length) * 100);
  }
  if (tasks.length > 0) {
    const done = tasks.filter((t) => isDone(t.status)).length;
    return Math.round((done / tasks.length) * 100);
  }
  const fallback = Number(project?.progress || 0);
  return Number.isFinite(fallback) ? Math.max(0, Math.min(100, Math.round(fallback))) : 0;
}

function latestPublishedUpdate(updates) {
  let latest = null;
  let latestMs = -1;
  for (const update of updates) {
    if (String(update?.status || '').toLowerCase() !== 'published') continue;
    const date = parseDate(update?.publishedAt || update?.updatedAt || update?.createdAt);
    if (!date) continue;
    if (date.getTime() > latestMs) {
      latestMs = date.getTime();
      latest = update;
    }
  }
  return latest ? { update: latest, at: new Date(latestMs) } : null;
}

function daysSince(date, now) {
  if (!date) return null;
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86400000));
}

export function buildClientOverview({ project = {}, tasks = [], updates = [], now = new Date() } = {}) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeUpdates = Array.isArray(updates) ? updates : [];

  const normalizedTasks = safeTasks.map((task) => {
    const status = String(task?.status || 'To do');
    const priority = normalizePriority(task?.priority);
    const due = task?.dueDate ?? task?.due ?? null;
    return {
      id: toId(task?._id ?? task?.id),
      title: String(task?.title || 'Untitled task'),
      status,
      priority,
      dueDate: toIsoDay(due),
      overdue: isOverdue(task, now),
    };
  });

  const totalTasks = normalizedTasks.length;
  const completedTasks = normalizedTasks.filter((t) => isDone(t.status)).length;
  const openTasks = totalTasks - completedTasks;
  const inProgress = normalizedTasks.filter((t) => t.status === 'In progress' || t.status === 'In review').length;
  const todo = normalizedTasks.filter((t) => t.status === 'To do').length;
  const overdueTasks = normalizedTasks.filter((t) => t.overdue);

  const priorityBreakdown = { High: 0, Medium: 0, Low: 0 };
  for (const task of normalizedTasks) {
    priorityBreakdown[task.priority] += 1;
  }
  const openHighPriority = normalizedTasks.filter((t) => t.priority === 'High' && !isDone(t.status)).length;

  const latest = latestPublishedUpdate(safeUpdates);
  const quietDays = latest ? daysSince(latest.at, now) : null;
  const progress = computeProgress(project, normalizedTasks);
  const projectDone = String(project?.status || '') === 'Done';

  let score = 100;
  score -= Math.min(40, overdueTasks.length * 10);
  score -= Math.min(20, openHighPriority * 5);
  if (!latest && !projectDone) score -= 10;
  if (quietDays !== null && quietDays >= 7 && !projectDone) {
    score -= quietDays >= 14 ? 20 : 10;
  }
  const healthScore = Math.max(15, Math.min(100, score));
  const healthLabel = healthScore >= 80 ? 'On track' : healthScore >= 55 ? 'Needs attention' : 'At risk';
  const healthTone = healthScore >= 80 ? 'green' : healthScore >= 55 ? 'orange' : 'red';

  const highlights = [];
  if (overdueTasks.length > 0) {
    highlights.push({
      id: 'overdue',
      tone: 'red',
      title: `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'}`,
      message: `${overdueTasks.length === 1 ? 'One task is' : 'These tasks are'} past the due date and still open.`,
    });
  }
  if (openHighPriority > 0) {
    highlights.push({
      id: 'high-priority',
      tone: 'orange',
      title: `${openHighPriority} high-priority open task${openHighPriority === 1 ? '' : 's'}`,
      message: 'High-priority work is still in progress or waiting to start.',
    });
  }
  if (inProgress > 0) {
    highlights.push({
      id: 'in-progress',
      tone: 'blue',
      title: `${inProgress} task${inProgress === 1 ? '' : 's'} in progress`,
      message: 'The development team is actively working on these items.',
    });
  }
  if (latest) {
    highlights.push({
      id: 'latest-update',
      tone: 'green',
      title: `Latest update: ${String(latest.update.title || 'Progress update')}`,
      message:
        quietDays === null
          ? 'A published progress update is available.'
          : quietDays === 0
            ? 'Published today.'
            : `Published ${quietDays} day${quietDays === 1 ? '' : 's'} ago.`,
    });
  } else if (!projectDone) {
    highlights.push({
      id: 'no-updates',
      tone: 'gray',
      title: 'No published updates yet',
      message: 'The development team has not published a project update yet.',
    });
  }
  if (highlights.length === 0) {
    highlights.push({
      id: 'all-clear',
      tone: 'green',
      title: 'Everything is on track',
      message: 'No overdue tasks and no high-priority work is waiting.',
    });
  }

  const summary =
    totalTasks === 0
      ? `No tasks have been added to ${project?.name || 'this project'} yet.`
      : `${completedTasks} of ${totalTasks} tasks are complete (${progress}%). ${openTasks} remain open${
          overdueTasks.length > 0 ? `, including ${overdueTasks.length} overdue` : ''
        }.`;

  return {
    projectName: String(project?.name || ''),
    progress,
    healthScore,
    healthLabel,
    healthTone,
    summary,
    stats: {
      totalTasks,
      completedTasks,
      openTasks,
      inProgress,
      todo,
      overdueCount: overdueTasks.length,
      openHighPriority,
      publishedUpdates: safeUpdates.filter((u) => String(u?.status || '').toLowerCase() === 'published').length,
    },
    priorityBreakdown,
    highlights,
    tasks: normalizedTasks,
    updatedAt: now.toISOString(),
  };
}

import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';

export const EXPORT_VERSION = 1;

const PROJECT_STATUSES = new Set(['Planning', 'In progress', 'Review', 'Done']);
const TASK_STATUSES = new Set(['To do', 'In progress', 'In review', 'Completed', 'Done']);
const TASK_PRIORITIES = new Set(['Low', 'Medium', 'High']);
const UPDATE_STATUSES = new Set(['Draft', 'Published']);
const MESSAGE_ROLES = new Set(['developer', 'client']);

function idStr(value) {
  if (!value) return '';
  return typeof value === 'string' ? value : String(value._id || value.id || value);
}

function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function cleanStringList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || '').trim()).filter(Boolean);
}

/**
 * Formats raw database documents into a portable, secret-free export payload.
 */
export function buildExportPayload({ projects = [], tasks = [], updates = [], messages = [], exportedAt = new Date() }) {
  return {
    version: EXPORT_VERSION,
    exportedAt: toIso(exportedAt) || new Date().toISOString(),
    data: {
      projects: projects.map((p) => ({
        id: idStr(p._id || p.id),
        name: String(p.name || ''),
        clientName: String(p.clientName || ''),
        clientEmail: String(p.clientEmail || ''),
        description: String(p.description || ''),
        status: PROJECT_STATUSES.has(p.status) ? p.status : 'Planning',
        repoUrl: String(p.repoUrl || ''),
        repoSummary: String(p.repoSummary || ''),
        milestones: Array.isArray(p.milestones)
          ? p.milestones.map((m) => ({
              id: idStr(m._id || m.id),
              label: String(m.label || ''),
              done: Boolean(m.done),
            }))
          : [],
        shareEnabled: Boolean(p.shareEnabled),
        shareViewOnly: p.shareViewOnly !== false,
      })),
      tasks: tasks.map((t) => ({
        id: idStr(t._id || t.id),
        projectId: idStr(t.project || t.projectId),
        milestoneId: idStr(t.milestoneId) || null,
        title: String(t.title || ''),
        description: String(t.description || ''),
        prompt: typeof t.prompt === 'string' && t.prompt.trim() ? t.prompt.trim() : null,
        status: TASK_STATUSES.has(t.status) ? t.status : 'To do',
        priority: TASK_PRIORITIES.has(t.priority) ? t.priority : 'Medium',
        dueDate: toIso(t.dueDate),
      })),
      updates: updates.map((u) => ({
        id: idStr(u._id || u.id),
        projectId: idStr(u.project || u.projectId),
        milestoneId: idStr(u.milestoneId) || null,
        title: String(u.title || ''),
        summary: String(u.summary || ''),
        completed: cleanStringList(u.completed),
        inProgress: cleanStringList(u.inProgress),
        blockers: cleanStringList(u.blockers),
        status: UPDATE_STATUSES.has(u.status) ? u.status : 'Draft',
      })),
      messages: messages.map((m) => ({
        id: idStr(m._id || m.id),
        projectId: idStr(m.project || m.projectId),
        senderRole: MESSAGE_ROLES.has(m.senderRole) ? m.senderRole : 'developer',
        senderName: String(m.senderName || ''),
        text: String(m.text || ''),
      })),
    },
  };
}

/**
 * Validates and normalizes an incoming import payload at the API boundary.
 */
export function validateImportPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AppError('Import file must be a JSON object.', 400);
  }
  if (raw.version !== EXPORT_VERSION) {
    throw new AppError(`Unsupported export version "${raw.version ?? 'missing'}". Expected version ${EXPORT_VERSION}.`, 400);
  }
  const { data } = raw;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('Import payload is missing the "data" object.', 400);
  }

  for (const key of ['projects', 'tasks', 'updates', 'messages']) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      throw new AppError(`"data.${key}" must be an array.`, 400);
    }
  }

  const projects = (data.projects || []).map((p, idx) => {
    if (!p || typeof p !== 'object') throw new AppError(`Project at index ${idx} must be an object.`, 400);
    const name = String(p.name || '').trim();
    if (!name) throw new AppError(`Project at index ${idx} is missing a name.`, 400);
    const milestones = Array.isArray(p.milestones)
      ? p.milestones
          .filter((m) => m && String(m.label || '').trim())
          .map((m) => ({
            id: idStr(m.id || m._id),
            label: String(m.label).trim(),
            done: Boolean(m.done),
          }))
      : [];
    return {
      id: idStr(p.id || p._id),
      name,
      clientName: String(p.clientName || '').trim(),
      clientEmail: String(p.clientEmail || '').trim().toLowerCase(),
      description: String(p.description || '').trim(),
      status: PROJECT_STATUSES.has(p.status) ? p.status : 'Planning',
      repoUrl: String(p.repoUrl || '').trim(),
      repoSummary: String(p.repoSummary || '').trim(),
      milestones,
      shareEnabled: Boolean(p.shareEnabled),
      shareViewOnly: p.shareViewOnly !== false,
    };
  });

  const tasks = (data.tasks || []).map((t, idx) => {
    if (!t || typeof t !== 'object') throw new AppError(`Task at index ${idx} must be an object.`, 400);
    const title = String(t.title || '').trim();
    if (!title) throw new AppError(`Task at index ${idx} is missing a title.`, 400);
    const projectId = idStr(t.projectId || t.project);
    if (!projectId) throw new AppError(`Task at index ${idx} is missing a projectId.`, 400);
    const dueDate = t.dueDate ? new Date(t.dueDate) : null;
    if (dueDate && Number.isNaN(dueDate.getTime())) {
      throw new AppError(`Task at index ${idx} has an invalid dueDate.`, 400);
    }
    return {
      projectId,
      milestoneId: idStr(t.milestoneId) || null,
      title,
      description: String(t.description || '').trim(),
      prompt: typeof t.prompt === 'string' && t.prompt.trim() ? t.prompt.trim() : null,
      status: TASK_STATUSES.has(t.status) ? t.status : 'To do',
      priority: TASK_PRIORITIES.has(t.priority) ? t.priority : 'Medium',
      dueDate,
    };
  });

  const updates = (data.updates || []).map((u, idx) => {
    if (!u || typeof u !== 'object') throw new AppError(`Update at index ${idx} must be an object.`, 400);
    const title = String(u.title || '').trim();
    if (!title) throw new AppError(`Update at index ${idx} is missing a title.`, 400);
    const projectId = idStr(u.projectId || u.project);
    if (!projectId) throw new AppError(`Update at index ${idx} is missing a projectId.`, 400);
    return {
      projectId,
      milestoneId: idStr(u.milestoneId) || null,
      title,
      summary: String(u.summary || '').trim(),
      completed: cleanStringList(u.completed),
      inProgress: cleanStringList(u.inProgress),
      blockers: cleanStringList(u.blockers),
      status: UPDATE_STATUSES.has(u.status) ? u.status : 'Draft',
    };
  });

  const messages = (data.messages || []).map((m, idx) => {
    if (!m || typeof m !== 'object') throw new AppError(`Message at index ${idx} must be an object.`, 400);
    const text = String(m.text || '').trim();
    if (!text) throw new AppError(`Message at index ${idx} is missing text.`, 400);
    const projectId = idStr(m.projectId || m.project);
    if (!projectId) throw new AppError(`Message at index ${idx} is missing a projectId.`, 400);
    return {
      projectId,
      senderRole: MESSAGE_ROLES.has(m.senderRole) ? m.senderRole : 'developer',
      senderName: String(m.senderName || '').trim(),
      text,
    };
  });

  return { version: EXPORT_VERSION, data: { projects, tasks, updates, messages } };
}

const defaultModels = { Project, Task, Update, Message };

export async function exportUserData(userId, models = defaultModels) {
  const projects = await models.Project.find({ owner: userId }).sort({ createdAt: 1 }).lean();
  const projectIds = projects.map((p) => p._id);

  if (!projectIds.length) {
    return buildExportPayload({ projects: [], tasks: [], updates: [], messages: [] });
  }

  const [tasks, updates, messages] = await Promise.all([
    models.Task.find({ project: { $in: projectIds } }).sort({ createdAt: 1 }).lean(),
    models.Update.find({ project: { $in: projectIds } }).sort({ createdAt: 1 }).lean(),
    models.Message.find({ project: { $in: projectIds } }).sort({ createdAt: 1 }).lean(),
  ]);

  return buildExportPayload({ projects, tasks, updates, messages });
}

export async function importUserData(userId, rawPayload, { mode = 'merge', models = defaultModels } = {}) {
  if (mode !== 'merge' && mode !== 'replace') {
    throw new AppError('Import mode must be "merge" or "replace".', 400);
  }

  const { data } = validateImportPayload(rawPayload);

  if (mode === 'replace') {
    const owned = await models.Project.find({ owner: userId }).select('_id').lean();
    const ownedIds = owned.map((p) => p._id);
    if (ownedIds.length) {
      await Promise.all([
        models.Task.deleteMany({ project: { $in: ownedIds } }),
        models.Update.deleteMany({ project: { $in: ownedIds } }),
        models.Message.deleteMany({ project: { $in: ownedIds } }),
        models.Project.deleteMany({ _id: { $in: ownedIds } }),
      ]);
    }
  }

  const projectIdMap = new Map();
  const milestoneIdMap = new Map();

  for (const p of data.projects) {
    const milestones = p.milestones.map((m) => {
      const newMilestoneId = new mongoose.Types.ObjectId();
      if (m.id) milestoneIdMap.set(m.id, newMilestoneId);
      return { _id: newMilestoneId, label: m.label, done: m.done };
    });

    const created = await models.Project.create({
      owner: userId,
      name: p.name,
      clientName: p.clientName,
      clientEmail: p.clientEmail,
      description: p.description,
      status: p.status,
      repoUrl: p.repoUrl,
      repoSummary: p.repoSummary,
      milestones,
      shareEnabled: p.shareEnabled,
      shareViewOnly: p.shareViewOnly,
    });

    if (p.id) projectIdMap.set(p.id, created._id);
  }

  const taskDocs = data.tasks
    .filter((t) => projectIdMap.has(t.projectId))
    .map((t) => ({
      project: projectIdMap.get(t.projectId),
      owner: userId,
      milestoneId: t.milestoneId ? (milestoneIdMap.get(t.milestoneId) || null) : null,
      title: t.title,
      description: t.description,
      prompt: t.prompt ?? null,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
    }));

  const updateDocs = data.updates
    .filter((u) => projectIdMap.has(u.projectId))
    .map((u) => ({
      project: projectIdMap.get(u.projectId),
      owner: userId,
      milestoneId: u.milestoneId ? (milestoneIdMap.get(u.milestoneId) || null) : null,
      title: u.title,
      summary: u.summary,
      completed: u.completed,
      inProgress: u.inProgress,
      blockers: u.blockers,
      status: u.status,
    }));

  const messageDocs = data.messages
    .filter((m) => projectIdMap.has(m.projectId))
    .map((m) => ({
      project: projectIdMap.get(m.projectId),
      senderRole: m.senderRole,
      senderName: m.senderName,
      text: m.text,
    }));

  const [createdTasks, createdUpdates, createdMessages] = await Promise.all([
    taskDocs.length ? models.Task.insertMany(taskDocs) : [],
    updateDocs.length ? models.Update.insertMany(updateDocs) : [],
    messageDocs.length ? models.Message.insertMany(messageDocs) : [],
  ]);

  return {
    mode,
    imported: {
      projects: data.projects.length,
      tasks: createdTasks.length,
      updates: createdUpdates.length,
      messages: createdMessages.length,
    },
  };
}

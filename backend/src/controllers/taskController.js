import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Message } from '../models/Message.js';
import { emitToProject } from '../utils/socket.js';
import { dispatchWorkflowTrigger } from '../services/workflowEngine.js';

async function getAccessibleProject(projectId, userId) {
  const project = await Project.findById(projectId);
  const uid = userId.toString();
  const allowed =
    project &&
    (project.owner.toString() === uid ||
      (Array.isArray(project.collaborators) && project.collaborators.some((c) => c.toString() === uid)));
  if (!allowed) {
    throw new AppError('Project not found.', 404);
  }
  return project;
}

async function accessibleProjectIds(userId) {
  const projects = await Project.find({
    $or: [{ owner: userId }, { collaborators: userId }],
  }).select('_id').lean();
  return projects.map((p) => p._id);
}

export const listTasks = asyncHandler(async (req, res) => {
  const { projectId } = req.query;
  const allowedIds = await accessibleProjectIds(req.user._id);
  const filter = { project: { $in: allowedIds } };
  if (projectId) {
    if (!allowedIds.some((id) => id.toString() === String(projectId))) {
      return res.json({ tasks: [] });
    }
    filter.project = projectId;
  }
  const tasks = await Task.find(filter).sort({ createdAt: -1 });
  res.json({ tasks });
});

export const createTask = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, title, description, prompt, status, priority, dueDate } = req.body;
  if (!projectId || !title) throw new AppError('Project and task title are required.', 400);

  await getAccessibleProject(projectId, req.user._id);

  const cleanPrompt = typeof prompt === 'string' && prompt.trim() ? prompt.trim() : null;

  const task = await Task.create({
    project: projectId,
    owner: req.user._id,
    milestoneId: milestoneId || null,
    title,
    description: description || '',
    prompt: cleanPrompt,
    status: status || 'To do',
    priority: priority || 'Medium',
    dueDate: dueDate || null,
  });

  emitToProject(projectId, 'project:tasks', { action: 'upsert', projectId: String(projectId), tasks: [task] });
  res.status(201).json({ task });
});

export const createManyTasks = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, titles } = req.body;
  if (!projectId || !Array.isArray(titles) || titles.length === 0) {
    throw new AppError('Project and task titles are required.', 400);
  }

  await getAccessibleProject(projectId, req.user._id);

  const docs = titles
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .map((title) => ({
      project: projectId,
      owner: req.user._id,
      milestoneId: milestoneId || null,
      title,
      status: 'To do',
      priority: 'Medium',
    }));

  const tasks = await Task.insertMany(docs);
  emitToProject(projectId, 'project:tasks', { action: 'upsert', projectId: String(projectId), tasks });
  res.status(201).json({ tasks });
});

export const updateTask = asyncHandler(async (req, res) => {
  const allowedIds = await accessibleProjectIds(req.user._id);
  const task = await Task.findOne({ _id: req.params.id, project: { $in: allowedIds } });
  if (!task) throw new AppError('Task not found.', 404);

  const prevStatus = task.status;
  const fields = ['title', 'description', 'status', 'priority', 'dueDate', 'milestoneId'];
  for (const field of fields) {
    if (req.body[field] !== undefined) task[field] = req.body[field];
  }
  if (req.body.prompt !== undefined) {
    task.prompt = typeof req.body.prompt === 'string' && req.body.prompt.trim() ? req.body.prompt.trim() : null;
  }

  await task.save();
  emitToProject(task.project, 'project:tasks', { action: 'upsert', projectId: task.project.toString(), tasks: [task] });

  if (task.status !== prevStatus) {
    const chatMsg = await Message.create({
      project: task.project,
      senderRole: 'developer',
      senderName: req.user.name || 'Developer',
      text: `Updated task "${task.title}" status: ${prevStatus} → ${task.status}`,
    });
    emitToProject(task.project, 'project:message', {
      projectId: task.project.toString(),
      message: chatMsg,
    });

    const projectDoc = await Project.findById(task.project);
    if (projectDoc) {
      void dispatchWorkflowTrigger({
        triggerType: 'task_changed',
        project: projectDoc,
        payload: {
          prevStatus,
          task: {
            id: task._id.toString(),
            title: task.title,
            status: task.status,
            priority: task.priority,
          },
        },
      });
    }
  }

  res.json({ task });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const allowedIds = await accessibleProjectIds(req.user._id);
  const task = await Task.findOne({ _id: req.params.id, project: { $in: allowedIds } });
  if (!task) throw new AppError('Task not found.', 404);
  const projectId = task.project.toString();
  const taskId = task._id.toString();
  await task.deleteOne();
  emitToProject(projectId, 'project:tasks', { action: 'delete', projectId, taskId, taskIds: [taskId] });
  res.json({ message: 'Task deleted.' });
});

export const deleteManyTasks = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body.ids)
    ? req.body.ids.map((id) => String(id || '').trim()).filter(Boolean)
    : [];
  if (!ids.length) throw new AppError('Select at least one task to delete.', 400);

  const allowedIds = await accessibleProjectIds(req.user._id);
  const matching = await Task.find({ _id: { $in: ids }, project: { $in: allowedIds } }).select('_id project').lean();
  if (!matching.length) return res.json({ deletedCount: 0, ids: [] });

  const deleteIds = matching.map((t) => t._id);
  await Task.deleteMany({ _id: { $in: deleteIds } });

  const byProject = new Map();
  for (const doc of matching) {
    const pid = doc.project.toString();
    if (!byProject.has(pid)) byProject.set(pid, []);
    byProject.get(pid).push(doc._id.toString());
  }
  for (const [projectId, taskIds] of byProject.entries()) {
    emitToProject(projectId, 'project:tasks', { action: 'delete', projectId, taskIds });
  }

  res.json({ deletedCount: deleteIds.length, ids: deleteIds.map((id) => id.toString()) });
});

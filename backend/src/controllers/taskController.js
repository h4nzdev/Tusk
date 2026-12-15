import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';

async function getOwnedProject(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project || project.owner.toString() !== userId.toString()) {
    throw new AppError('Project not found.', 404);
  }
  return project;
}

export const listTasks = asyncHandler(async (req, res) => {
  const { projectId } = req.query;
  const filter = { owner: req.user._id };
  if (projectId) filter.project = projectId;
  const tasks = await Task.find(filter).sort({ createdAt: -1 });
  res.json({ tasks });
});

export const createTask = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, title, description, status, priority, dueDate } = req.body;
  if (!projectId || !title) throw new AppError('Project and task title are required.', 400);

  await getOwnedProject(projectId, req.user._id);

  const task = await Task.create({
    project: projectId,
    owner: req.user._id,
    milestoneId: milestoneId || null,
    title,
    description: description || '',
    status: status || 'To do',
    priority: priority || 'Medium',
    dueDate: dueDate || null,
  });

  res.status(201).json({ task });
});

export const createManyTasks = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, titles } = req.body;
  if (!projectId || !Array.isArray(titles) || titles.length === 0) {
    throw new AppError('Project and task titles are required.', 400);
  }

  await getOwnedProject(projectId, req.user._id);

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
  res.status(201).json({ tasks });
});

export const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, owner: req.user._id });
  if (!task) throw new AppError('Task not found.', 404);

  const fields = ['title', 'description', 'status', 'priority', 'dueDate', 'milestoneId'];
  for (const field of fields) {
    if (req.body[field] !== undefined) task[field] = req.body[field];
  }

  await task.save();
  res.json({ task });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, owner: req.user._id });
  if (!task) throw new AppError('Task not found.', 404);
  await task.deleteOne();
  res.json({ message: 'Task deleted.' });
});

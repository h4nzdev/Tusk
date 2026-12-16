import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Update } from '../models/Update.js';

async function getOwnedProject(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project || project.owner.toString() !== userId.toString()) {
    throw new AppError('Project not found.', 404);
  }
  return project;
}

export const listUpdates = asyncHandler(async (req, res) => {
  const { projectId } = req.query;
  const filter = { owner: req.user._id };
  if (projectId) filter.project = projectId;
  const updates = await Update.find(filter).sort({ createdAt: -1 });
  res.json({ updates });
});

export const createUpdate = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, title, summary, completed, inProgress, blockers, status } = req.body;
  if (!projectId || !title) throw new AppError('Project and title are required.', 400);

  await getOwnedProject(projectId, req.user._id);

  const update = await Update.create({
    project: projectId,
    owner: req.user._id,
    milestoneId: milestoneId || null,
    title,
    summary: summary || '',
    completed: Array.isArray(completed) ? completed : [],
    inProgress: Array.isArray(inProgress) ? inProgress : [],
    blockers: Array.isArray(blockers) ? blockers : [],
    status: status === 'Published' ? 'Published' : 'Draft',
  });

  res.status(201).json({ update });
});

export const updateUpdate = asyncHandler(async (req, res) => {
  const update = await Update.findOne({ _id: req.params.id, owner: req.user._id });
  if (!update) throw new AppError('Update not found.', 404);

  const fields = ['milestoneId', 'title', 'summary', 'completed', 'inProgress', 'blockers', 'status'];
  for (const field of fields) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }

  await update.save();
  res.json({ update });
});

export const deleteUpdate = asyncHandler(async (req, res) => {
  const update = await Update.findOne({ _id: req.params.id, owner: req.user._id });
  if (!update) throw new AppError('Update not found.', 404);
  await update.deleteOne();
  res.json({ message: 'Update deleted.' });
});

import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Update } from '../models/Update.js';
import { notifyClientUpdate } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';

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

export const listUpdates = asyncHandler(async (req, res) => {
  const { projectId } = req.query;
  const allowedIds = await accessibleProjectIds(req.user._id);
  const filter = { project: { $in: allowedIds } };
  if (projectId) {
    if (!allowedIds.some((id) => id.toString() === String(projectId))) {
      return res.json({ updates: [] });
    }
    filter.project = projectId;
  }
  const updates = await Update.find(filter).sort({ createdAt: -1 });
  res.json({ updates });
});

export const createUpdate = asyncHandler(async (req, res) => {
  const { projectId, milestoneId, title, summary, completed, inProgress, blockers, status } = req.body;
  if (!projectId || !title) throw new AppError('Project and title are required.', 400);

  const project = await getAccessibleProject(projectId, req.user._id);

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

  emitToProject(project._id, 'project:update', { projectId: project._id.toString(), update });

  if (update.status === 'Published') {
    if (project.clientEmail) {
      notifyClientUpdate({
        to: project.clientEmail,
        clientName: project.clientName,
        project,
        update,
      });
    }
    notifyProjectTeam(project, {
      type: 'update',
      tone: 'green',
      title: `Update published · ${project.name}`,
      body: update.title,
      href: `/projects/${project._id}?tab=updates`,
    });
  }

  res.status(201).json({ update });
});

export const updateUpdate = asyncHandler(async (req, res) => {
  const allowedIds = await accessibleProjectIds(req.user._id);
  const update = await Update.findOne({ _id: req.params.id, project: { $in: allowedIds } });
  if (!update) throw new AppError('Update not found.', 404);

  const wasPublished = update.status === 'Published';
  const fields = ['milestoneId', 'title', 'summary', 'completed', 'inProgress', 'blockers', 'status'];
  for (const field of fields) {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  }

  await update.save();

  emitToProject(update.project, 'project:update', { projectId: update.project.toString(), update });

  if (!wasPublished && update.status === 'Published') {
    const project = await Project.findById(update.project);
    if (project?.clientEmail) {
      notifyClientUpdate({
        to: project.clientEmail,
        clientName: project.clientName,
        project,
        update,
      });
    }
    if (project) {
      notifyProjectTeam(project, {
        type: 'update',
        tone: 'green',
        title: `Update published · ${project.name}`,
        body: update.title,
        href: `/projects/${project._id}?tab=updates`,
      });
    }
  }

  res.json({ update });
});

export const deleteUpdate = asyncHandler(async (req, res) => {
  const allowedIds = await accessibleProjectIds(req.user._id);
  const update = await Update.findOne({ _id: req.params.id, project: { $in: allowedIds } });
  if (!update) throw new AppError('Update not found.', 404);
  await update.deleteOne();
  res.json({ message: 'Update deleted.' });
});

import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';

function assertOwner(project, userId) {
  if (!project || project.owner.toString() !== userId.toString()) {
    throw new AppError('Project not found.', 404);
  }
}

export const listProjects = asyncHandler(async (req, res) => {
  const projects = await Project.find({ owner: req.user._id }).sort({ updatedAt: -1 });
  res.json({ projects });
});

export const createProject = asyncHandler(async (req, res) => {
  const { name, clientName, description, status, repoUrl } = req.body;
  if (!name) throw new AppError('Project name is required.', 400);

  if (req.user.plan !== 'paid') {
    const count = await Project.countDocuments({ owner: req.user._id });
    if (count >= 1) {
      throw new AppError('Free plan can add only 1 project. Pay to add more.', 403);
    }
  }

  const project = await Project.create({
    owner: req.user._id,
    name,
    clientName: clientName || '',
    description: description || '',
    status: status || 'Planning',
    repoUrl: repoUrl || '',
  });

  res.status(201).json({ project });
});

export const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);
  res.json({ project });
});

export const updateProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const fields = ['name', 'clientName', 'description', 'status', 'repoUrl', 'shareEnabled'];
  for (const field of fields) {
    if (req.body[field] !== undefined) project[field] = req.body[field];
  }

  if (req.body.shareEnabled === true && !project.shareToken) {
    project.shareToken = crypto.randomBytes(16).toString('hex');
  }

  await project.save();
  res.json({ project });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  await Promise.all([
    Task.deleteMany({ project: project._id }),
    Update.deleteMany({ project: project._id }),
    Message.deleteMany({ project: project._id }),
    project.deleteOne(),
  ]);

  res.json({ message: 'Project deleted.' });
});

export const addMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const label = String(req.body.label || '').trim();
  if (!label) throw new AppError('Milestone name is required.', 400);

  project.milestones.push({ label, done: false });
  await project.save();
  res.status(201).json({ project });
});

export const toggleMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError('Milestone not found.', 404);

  milestone.done = !milestone.done;
  await project.save();
  res.json({ project });
});

export const removeMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError('Milestone not found.', 404);

  await Task.updateMany({ project: project._id, milestoneId: milestone._id }, { $set: { milestoneId: null } });
  milestone.deleteOne();
  await project.save();
  res.json({ project });
});

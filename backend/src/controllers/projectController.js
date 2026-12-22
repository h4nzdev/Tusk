import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret, encryptSecret } from '../utils/secret.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { AutopilotRun } from '../models/AutopilotRun.js';
import { notifyClientMilestone, notifyProjectInvite } from '../utils/mailer.js';
import { emitToProject, emitToUser, notifyProjectTeam, pushNotification } from '../utils/socket.js';

function cleanClientEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('Enter a valid client email address.', 400);
  }
  return email;
}

function isOwner(project, userId) {
  if (!project) return false;
  const ownerId = project.owner?._id?.toString?.() || project.owner?.toString?.() || '';
  return ownerId === userId.toString();
}

function canAccessProject(project, userId) {
  if (!project) return false;
  if (isOwner(project, userId)) return true;
  const uid = userId.toString();
  return Array.isArray(project.collaborators) && project.collaborators.some((c) => (c?._id?.toString?.() || c?.toString?.()) === uid);
}

function assertOwner(project, userId) {
  if (!isOwner(project, userId)) {
    throw new AppError('Only the project owner can perform this action.', 403);
  }
}

function assertAccess(project, userId) {
  if (!canAccessProject(project, userId)) {
    throw new AppError('Project not found.', 404);
  }
}

async function populateProject(project) {
  if (!project) return project;
  await project.populate([
    { path: 'owner', select: 'name email username' },
    { path: 'collaborators', select: 'name email username' },
  ]);
  return project;
}

function serializeProjectForDev(project) {
  const obj = project.toObject ? project.toObject() : { ...project };
  obj.sharePasscode = obj.sharePasscode ? decryptSecret(obj.sharePasscode) : '';
  return obj;
}

function sanitizeProjectForBroadcast(project) {
  const obj = project.toObject ? project.toObject() : { ...project };
  delete obj.sharePasscode;
  if (obj.autopilot) delete obj.autopilot.webhookSecret;
  return obj;
}

export const listProjects = asyncHandler(async (req, res) => {
  const projects = await Project.find({
    $or: [{ owner: req.user._id }, { collaborators: req.user._id }],
  })
    .select('+sharePasscode')
    .populate('owner', 'name email username')
    .populate('collaborators', 'name email username')
    .sort({ updatedAt: -1 });
  res.json({ projects: projects.map(serializeProjectForDev) });
});

export const createProject = asyncHandler(async (req, res) => {
  const { name, clientName, clientEmail, description, status, repoUrl, repoSummary } = req.body;
  if (!name) throw new AppError('Project name is required.', 400);

  if (req.user.plan !== 'paid' && req.user.role !== 'admin') {
    const count = await Project.countDocuments({ owner: req.user._id });
    if (count >= 1) {
      throw new AppError('Free plan can add only 1 project. Pay to add more.', 403);
    }
  }

  const project = await Project.create({
    owner: req.user._id,
    name,
    clientName: clientName || '',
    clientEmail: cleanClientEmail(clientEmail),
    description: description || '',
    status: status || 'Planning',
    repoUrl: repoUrl || '',
    repoSummary: repoSummary || '',
  });

  await populateProject(project);
  res.status(201).json({ project });
});

export const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id).select('+sharePasscode');
  assertAccess(project, req.user._id);
  await populateProject(project);
  res.json({ project: serializeProjectForDev(project) });
});

export const updateProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id).select('+sharePasscode');
  assertAccess(project, req.user._id);

  if (req.body.shareEnabled === true && req.user.plan !== 'paid' && req.user.role !== 'admin') {
    throw new AppError('Client sharing requires Tusk Complete (₱99 one-time). Upgrade to unlock.', 403);
  }

  const prevStatus = project.status;
  const fields = ['name', 'clientName', 'description', 'status', 'repoUrl', 'repoSummary', 'shareEnabled', 'shareViewOnly', 'sharePasscodeEnabled'];
  for (const field of fields) {
    if (req.body[field] !== undefined) project[field] = req.body[field];
  }
  if (req.body.clientEmail !== undefined) {
    project.clientEmail = cleanClientEmail(req.body.clientEmail);
  }
  if (req.body.sharePasscode !== undefined) {
    const cleanCode = String(req.body.sharePasscode || '').trim().toUpperCase().slice(0, 16);
    project.sharePasscode = cleanCode ? encryptSecret(cleanCode) : '';
  }
  if (project.sharePasscodeEnabled && !project.sharePasscode) {
    const autoCode = `TS-${Math.floor(1000 + Math.random() * 8999)}`;
    project.sharePasscode = encryptSecret(autoCode);
  }

  if (req.body.shareEnabled === true && !project.shareToken) {
    project.shareToken = crypto.randomBytes(16).toString('hex');
  }

  await project.save();
  await populateProject(project);
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });
  if (project.status !== prevStatus) {
    const chatMsg = await Message.create({
      project: project._id,
      senderRole: 'developer',
      senderName: req.user.name || 'Developer',
      text: `Updated project status: ${prevStatus} → ${project.status}`,
    });
    emitToProject(project._id, 'project:message', {
      projectId: project._id.toString(),
      message: chatMsg,
    });
  }
  res.json({ project: serializeProjectForDev(project) });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  await Promise.all([
    Task.deleteMany({ project: project._id }),
    Update.deleteMany({ project: project._id }),
    Message.deleteMany({ project: project._id }),
    AutopilotRun.deleteMany({ project: project._id }),
    project.deleteOne(),
  ]);

  res.json({ message: 'Project deleted.' });
});

export const addMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertAccess(project, req.user._id);

  const label = String(req.body.label || '').trim();
  if (!label) throw new AppError('Milestone name is required.', 400);

  project.milestones.push({ label, done: false });
  await project.save();
  await populateProject(project);
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });
  res.status(201).json({ project });
});

export const toggleMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertAccess(project, req.user._id);

  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError('Milestone not found.', 404);

  milestone.done = !milestone.done;
  await project.save();

  if (milestone.done) {
    const total = project.milestones.length || 1;
    const doneCount = project.milestones.filter((m) => m.done).length;
    const progress = Math.round((doneCount / total) * 100);
    if (project.clientEmail) {
      notifyClientMilestone({
        to: project.clientEmail,
        clientName: project.clientName,
        project,
        milestoneLabel: milestone.label,
        progress,
      });
    }
    notifyProjectTeam(project, {
      type: 'milestone',
      tone: 'green',
      title: `Milestone completed · ${project.name}`,
      body: `${milestone.label} (${progress}% complete)`,
      href: `/projects/${project._id}`,
    });
  }

  await populateProject(project);
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });
  const milestoneMsg = await Message.create({
    project: project._id,
    senderRole: 'developer',
    senderName: req.user.name || 'Developer',
    text: milestone.done
      ? `Completed milestone "${milestone.label}"`
      : `Reopened milestone "${milestone.label}"`,
  });
  emitToProject(project._id, 'project:message', {
    projectId: project._id.toString(),
    message: milestoneMsg,
  });
  res.json({ project });
});

export const removeMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertAccess(project, req.user._id);

  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError('Milestone not found.', 404);

  await Promise.all([
    Task.updateMany({ project: project._id, milestoneId: milestone._id }, { $set: { milestoneId: null } }),
    Update.updateMany({ project: project._id, milestoneId: milestone._id }, { $set: { milestoneId: null } }),
  ]);
  milestone.deleteOne();
  await project.save();
  await populateProject(project);
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });
  res.json({ project });
});

export const reorderMilestones = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertAccess(project, req.user._id);

  const ids = Array.isArray(req.body.milestoneIds) ? req.body.milestoneIds.map(String) : [];
  if (!ids.length) throw new AppError('milestoneIds array is required.', 400);

  const byId = new Map(project.milestones.map((m) => [m._id.toString(), m]));
  const ordered = [];
  const seen = new Set();
  for (const id of ids) {
    const item = byId.get(id);
    if (item && !seen.has(id)) {
      ordered.push(item);
      seen.add(id);
    }
  }
  for (const item of project.milestones) {
    if (!seen.has(item._id.toString())) ordered.push(item);
  }

  project.milestones = ordered;
  await project.save();
  await populateProject(project);
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });
  res.json({ project });
});

export const inviteCollaborator = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const raw = String(req.body.identifier || req.body.username || req.body.email || '').trim();
  if (!raw) throw new AppError('Enter a developer @username or email address.', 400);

  const isEmail = raw.includes('@') && !raw.startsWith('@');
  const query = isEmail
    ? { email: raw.toLowerCase() }
    : { username: raw.replace(/^@+/, '').toLowerCase() };

  const target = await User.findOne(query);
  if (!target) {
    throw new AppError(
      isEmail
        ? `No Tusk account found with email ${raw}.`
        : `No developer found with username @${raw.replace(/^@+/, '').toLowerCase()}.`,
      404,
    );
  }
  if (target._id.toString() === req.user._id.toString()) {
    throw new AppError('You are already the owner of this project.', 400);
  }

  const already = (project.collaborators || []).some((id) => id.toString() === target._id.toString());
  if (already) {
    throw new AppError(`${target.username ? `@${target.username}` : target.name} is already a collaborator.`, 409);
  }

  project.collaborators.push(target._id);
  await project.save();
  await populateProject(project);

  const inviterName = req.user.name || (req.user.username ? `@${req.user.username}` : 'A developer');
  if (target.email && target.emailNotifications !== false) {
    notifyProjectInvite({
      to: target.email,
      recipientName: target.name,
      inviterName,
      project,
    });
  }
  pushNotification({
    userId: target._id,
    projectId: project._id,
    type: 'invite',
    tone: 'blue',
    title: `Invited to ${project.name}`,
    body: `${inviterName} added you as a collaborator.`,
    href: `/projects/${project._id}`,
  });
  emitToUser(target._id, 'project:invited', { project: sanitizeProjectForBroadcast(project) });
  emitToProject(project._id, 'project:updated', { project: sanitizeProjectForBroadcast(project) });

  res.status(201).json({ project, invited: target.toSafeObject() });
});

export const removeCollaborator = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  assertOwner(project, req.user._id);

  const targetId = String(req.params.userId || '').trim();
  project.collaborators = (project.collaborators || []).filter((id) => id.toString() !== targetId);
  await project.save();
  await populateProject(project);
  res.json({ project });
});

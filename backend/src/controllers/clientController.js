import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret } from '../utils/secret.js';
import { parseRepoSlug } from './githubController.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { notifyDevClientTasks, notifyNewMessage } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';
import { chat as runAssistantChat, draftTasks as runDraftTasks } from './assistantController.js';
import { buildClientOverview } from '../services/clientOverviewService.js';
import { dispatchWorkflowTrigger } from '../services/workflowEngine.js';

function relativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

async function fetchLiveRepoHighlights(repoUrl, ownerId) {
  const slug = parseRepoSlug(repoUrl);
  if (!slug) return null;

  const owner = await User.findById(ownerId).select('+githubAccessToken');
  const token = decryptSecret(owner?.githubAccessToken);
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  try {
    const [commitsRes, pullsRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${slug}/commits?per_page=5`, { headers }),
      fetch(`https://api.github.com/repos/${slug}/pulls?state=all&per_page=4`, { headers }),
    ]);
    const commitsRaw = commitsRes.ok ? await commitsRes.json().catch(() => []) : [];
    const pullsRaw = pullsRes.ok ? await pullsRes.json().catch(() => []) : [];

    const commits = (Array.isArray(commitsRaw) ? commitsRaw : []).map((c) => ({
      sha: String(c.sha || '').slice(0, 7),
      message: String(c.commit?.message || '').split('\n')[0],
      author: c.author?.login || c.commit?.author?.name || 'Developer',
      time: relativeTime(c.commit?.author?.date),
      url: c.html_url || '',
    }));

    const pulls = (Array.isArray(pullsRaw) ? pullsRaw : []).map((pr) => ({
      number: pr.number,
      title: pr.title,
      author: pr.user?.login || 'Developer',
      state: pr.merged_at ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed',
      updated: relativeTime(pr.updated_at),
      url: pr.html_url || '',
    }));

    return {
      name: slug,
      live: commitsRes.ok || pullsRes.ok,
      commits,
      pulls,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return { name: slug, live: false, commits: [], pulls: [], fetchedAt: new Date().toISOString() };
  }
}

function readProvidedPasscode(req) {
  return String(
    req.headers['x-share-passcode'] || req.query.passcode || req.body?.passcode || '',
  )
    .trim()
    .toUpperCase();
}

function isPasscodeValid(project, req) {
  if (!project.sharePasscodeEnabled || !project.sharePasscode) return true;
  const expected = decryptSecret(project.sharePasscode).trim().toUpperCase();
  if (!expected) return true;
  return readProvidedPasscode(req) === expected;
}

function sanitizeClientProject(project) {
  const obj = project.toObject ? project.toObject() : { ...project };
  delete obj.sharePasscode;
  return obj;
}

export const getSharedProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);

  if (!isPasscodeValid(project, req)) {
    const provided = readProvidedPasscode(req);
    return res.json({
      requiresPasscode: true,
      invalidPasscode: Boolean(provided),
      projectName: project.name,
      clientName: project.clientName || '',
    });
  }

  const [tasks, updates, messages, github] = await Promise.all([
    Task.find({ project: project._id }).sort({ createdAt: -1 }),
    Update.find({ project: project._id, status: 'Published' }).sort({ createdAt: -1 }),
    Message.find({ project: project._id }).sort({ createdAt: 1 }),
    fetchLiveRepoHighlights(project.repoUrl, project.owner),
  ]);

  res.json({ project: sanitizeClientProject(project), tasks, updates, messages, github });
});

export const getSharedOverview = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);

  if (!isPasscodeValid(project, req)) {
    const provided = readProvidedPasscode(req);
    return res.json({
      requiresPasscode: true,
      invalidPasscode: Boolean(provided),
      projectName: project.name,
      clientName: project.clientName || '',
    });
  }

  const [tasks, updates] = await Promise.all([
    Task.find({ project: project._id }).sort({ createdAt: -1 }),
    Update.find({ project: project._id, status: 'Published' }).sort({ createdAt: -1 }),
  ]);

  const plain = (doc) => (typeof doc?.toObject === 'function' ? doc.toObject() : doc);
  const overview = buildClientOverview({
    project: plain(project),
    tasks: tasks.map(plain),
    updates: updates.map(plain),
  });
  res.json({ overview });
});

export const postSharedMessage = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true })
    .select('+sharePasscode')
    .populate('owner', 'name email emailNotifications');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);

  const text = String(req.body.text || '').trim();
  if (!text) throw new AppError('Message is required.', 400);

  const message = await Message.create({
    project: project._id,
    senderRole: 'client',
    senderName: String(req.body.senderName || 'Client').trim() || 'Client',
    text,
  });

  emitToProject(project._id, 'project:message', { projectId: project._id.toString(), message });

  notifyProjectTeam(project, {
    type: 'message',
    tone: 'blue',
    title: `Client message on ${project.name}`,
    body: `${message.senderName}: ${text}`,
    href: `/projects/${project._id}?tab=chat`,
  });

  if (project.owner?.email && project.owner.emailNotifications !== false) {
    notifyNewMessage({
      to: project.owner.email,
      recipientName: project.owner.name || 'Developer',
      senderName: message.senderName,
      senderRole: 'client',
      project,
      text,
    });
  }

  void dispatchWorkflowTrigger({
    triggerType: 'client_msg',
    project,
    payload: {
      message: {
        id: message._id.toString(),
        senderName: message.senderName,
        senderRole: message.senderRole,
        text,
      },
    },
  });

  res.status(201).json({ message });
});

export const addSharedMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);
  if (project.shareViewOnly !== false) {
    throw new AppError('This client portal is view-only. Ask the developer to disable View-only access in Shared Access.', 403);
  }

  const label = String(req.body.label || '').trim().slice(0, 120);
  if (!label) throw new AppError('Milestone name is required.', 400);

  project.milestones.push({ label, done: false });
  await project.save();
  const safe = sanitizeClientProject(project);
  emitToProject(project._id, 'project:updated', { project: safe });
  notifyProjectTeam(project, {
    type: 'milestone',
    tone: 'blue',
    title: `Client added milestone · ${project.name}`,
    body: label,
    href: `/projects/${project._id}`,
  });
  res.status(201).json({ project: safe });
});

export const updateSharedMilestone = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);
  if (project.shareViewOnly !== false) {
    throw new AppError('This client portal is view-only. Ask the developer to disable View-only access in Shared Access.', 403);
  }

  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) throw new AppError('Milestone not found.', 404);

  if (req.body.label !== undefined) {
    const clean = String(req.body.label || '').trim().slice(0, 120);
    if (!clean) throw new AppError('Milestone name cannot be empty.', 400);
    milestone.label = clean;
  }
  if (req.body.done !== undefined) {
    milestone.done = Boolean(req.body.done);
  } else if (req.body.label === undefined) {
    milestone.done = !milestone.done;
  }

  await project.save();
  const safe = sanitizeClientProject(project);
  emitToProject(project._id, 'project:updated', { project: safe });
  notifyProjectTeam(project, {
    type: 'milestone',
    tone: milestone.done ? 'green' : 'blue',
    title: `Client updated milestone · ${project.name}`,
    body: `${milestone.label} (${milestone.done ? 'Completed' : 'In progress'})`,
    href: `/projects/${project._id}`,
  });
  res.json({ project: safe });
});

function emailProjectTeamForClientTasks(project, milestoneId, titles) {
  const milestone = milestoneId
    ? (project.milestones || []).find((m) => m._id.toString() === milestoneId.toString())
    : null;
  const members = [project.owner, ...(Array.isArray(project.collaborators) ? project.collaborators : [])].filter(
    (u) => u && typeof u === 'object' && u.email && u.emailNotifications !== false,
  );
  const seen = new Set();
  for (const member of members) {
    const email = String(member.email).toLowerCase();
    if (seen.has(email)) continue;
    seen.add(email);
    notifyDevClientTasks({
      to: member.email,
      recipientName: member.name || 'Developer',
      clientName: project.clientName || 'Client',
      project,
      milestoneLabel: milestone?.label || '',
      titles,
    });
  }
}

export const addSharedTasks = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true })
    .select('+sharePasscode')
    .populate('owner', 'name email emailNotifications')
    .populate('collaborators', 'name email emailNotifications');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);
  if (project.shareViewOnly !== false) {
    throw new AppError('This client portal is view-only. Ask the developer to disable View-only access in Shared Access.', 403);
  }

  const rawMilestoneId = req.body.milestoneId ? String(req.body.milestoneId).trim() : null;
  const milestoneId =
    rawMilestoneId && project.milestones.some((m) => m._id.toString() === rawMilestoneId)
      ? rawMilestoneId
      : null;

  if (Array.isArray(req.body.titles)) {
    const cleanTitles = req.body.titles
      .map((t) => String(t || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 15);
    if (!cleanTitles.length) throw new AppError('Enter at least one task title.', 400);

    const docs = cleanTitles.map((title) => ({
      project: project._id,
      owner: project.owner?._id || project.owner,
      milestoneId,
      title,
      status: 'To do',
      priority: 'Medium',
    }));
    const tasks = await Task.insertMany(docs);
    emitToProject(project._id, 'project:tasks', { action: 'upsert', projectId: project._id.toString(), tasks });
    notifyProjectTeam(project, {
      type: 'task',
      tone: 'blue',
      title: `Client added ${tasks.length} task${tasks.length === 1 ? '' : 's'} · ${project.name}`,
      body: cleanTitles.slice(0, 3).join(', '),
      href: `/projects/${project._id}?tab=tasks`,
    });
    emailProjectTeamForClientTasks(project, milestoneId, cleanTitles);
    return res.status(201).json({ tasks });
  }

  const title = String(req.body.title || '').trim().slice(0, 120);
  if (!title) throw new AppError('Task title is required.', 400);
  const validPriorities = ['Low', 'Medium', 'High'];
  const priority = validPriorities.includes(req.body.priority) ? req.body.priority : 'Medium';

  const task = await Task.create({
    project: project._id,
    owner: project.owner?._id || project.owner,
    milestoneId,
    title,
    description: String(req.body.description || '').trim().slice(0, 2000),
    status: 'To do',
    priority,
    dueDate: req.body.dueDate || null,
  });

  emitToProject(project._id, 'project:tasks', { action: 'upsert', projectId: project._id.toString(), tasks: [task] });
  notifyProjectTeam(project, {
    type: 'task',
    tone: 'blue',
    title: `Client added a task · ${project.name}`,
    body: title,
    href: `/projects/${project._id}?tab=tasks`,
  });
  emailProjectTeamForClientTasks(project, milestoneId, [title]);
  res.status(201).json({ task, tasks: [task] });
});

export const updateSharedTask = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);
  if (project.shareViewOnly !== false) {
    throw new AppError('This client portal is view-only. Ask the developer to disable View-only access in Shared Access.', 403);
  }

  const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
  if (!task) throw new AppError('Task not found.', 404);

  if (req.body.title !== undefined) {
    const clean = String(req.body.title || '').trim().slice(0, 120);
    if (!clean) throw new AppError('Task title cannot be empty.', 400);
    task.title = clean;
  }
  if (req.body.description !== undefined) {
    task.description = String(req.body.description || '').trim().slice(0, 2000);
  }
  const validStatuses = ['To do', 'In progress', 'In review', 'Completed'];
  if (req.body.status !== undefined && validStatuses.includes(req.body.status)) {
    task.status = req.body.status;
  }
  const validPriorities = ['Low', 'Medium', 'High'];
  if (req.body.priority !== undefined && validPriorities.includes(req.body.priority)) {
    task.priority = req.body.priority;
  }
  if (req.body.dueDate !== undefined) {
    task.dueDate = req.body.dueDate || null;
  }

  await task.save();
  emitToProject(project._id, 'project:tasks', { action: 'upsert', projectId: project._id.toString(), tasks: [task] });
  notifyProjectTeam(project, {
    type: 'task',
    tone: task.status === 'Completed' ? 'green' : 'blue',
    title: `Client updated task · ${project.name}`,
    body: `${task.title} (${task.status})`,
    href: `/projects/${project._id}?tab=tasks`,
  });
  res.json({ task });
});

export const clientAssistantChat = asyncHandler(async (req, res, next) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);

  const owner = await User.findById(project.owner).select('-password');
  if (!owner) throw new AppError('Project owner not found.', 404);

  req.user = owner;
  req.body = { ...req.body, projectId: project._id.toString() };
  return runAssistantChat(req, res, next);
});

export const clientDraftTasks = asyncHandler(async (req, res, next) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true }).select('+sharePasscode');
  if (!project) throw new AppError('Shared project not found.', 404);
  if (!isPasscodeValid(project, req)) throw new AppError('Valid share passcode required.', 401);
  if (project.shareViewOnly !== false) {
    throw new AppError('This client portal is view-only. Ask the developer to disable View-only access in Shared Access.', 403);
  }

  const owner = await User.findById(project.owner).select('-password');
  if (!owner) throw new AppError('Project owner not found.', 404);

  req.user = owner;
  req.body = {
    ...req.body,
    projectId: project._id.toString(),
    projectName: project.name,
    projectDescription: project.description || '',
  };
  return runDraftTasks(req, res, next);
});

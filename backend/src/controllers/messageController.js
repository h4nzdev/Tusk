import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Message } from '../models/Message.js';
import { notifyNewMessage } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';

async function getOwnedProject(projectId, userId) {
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

export const listMessages = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  await getOwnedProject(projectId, req.user._id);
  const messages = await Message.find({ project: projectId }).sort({ createdAt: 1 });
  res.json({ messages });
});

export const createMessage = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const project = await getOwnedProject(projectId, req.user._id);

  const text = String(req.body.text || '').trim();
  if (!text) throw new AppError('Message is required.', 400);

  const message = await Message.create({
    project: projectId,
    senderRole: 'developer',
    senderName: req.user.name || 'Developer',
    text,
  });

  emitToProject(project._id, 'project:message', { projectId: project._id.toString(), message });

  notifyProjectTeam(project, {
    excludeUserId: req.user._id,
    type: 'message',
    tone: 'blue',
    title: `New message on ${project.name}`,
    body: `${message.senderName}: ${text}`,
    href: `/projects/${project._id}?tab=chat`,
  });

  if (project.clientEmail) {
    notifyNewMessage({
      to: project.clientEmail,
      recipientName: project.clientName || 'there',
      senderName: message.senderName,
      senderRole: 'developer',
      project,
      text,
    });
  }

  res.status(201).json({ message });
});

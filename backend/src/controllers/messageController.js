import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Message } from '../models/Message.js';

async function getOwnedProject(projectId, userId) {
  const project = await Project.findById(projectId);
  if (!project || project.owner.toString() !== userId.toString()) {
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
  await getOwnedProject(projectId, req.user._id);

  const text = String(req.body.text || '').trim();
  if (!text) throw new AppError('Message is required.', 400);

  const message = await Message.create({
    project: projectId,
    senderRole: 'developer',
    senderName: req.user.name || 'Developer',
    text,
  });

  res.status(201).json({ message });
});

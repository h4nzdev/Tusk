import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';

export const getSharedProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true });
  if (!project) throw new AppError('Shared project not found.', 404);

  const [tasks, updates, messages] = await Promise.all([
    Task.find({ project: project._id }).sort({ createdAt: -1 }),
    Update.find({ project: project._id, status: 'Published' }).sort({ createdAt: -1 }),
    Message.find({ project: project._id }).sort({ createdAt: 1 }),
  ]);

  res.json({ project, tasks, updates, messages });
});

export const postSharedMessage = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ shareToken: req.params.token, shareEnabled: true });
  if (!project) throw new AppError('Shared project not found.', 404);

  const text = String(req.body.text || '').trim();
  if (!text) throw new AppError('Message is required.', 400);

  const message = await Message.create({
    project: project._id,
    senderRole: 'client',
    senderName: String(req.body.senderName || 'Client').trim() || 'Client',
    text,
  });

  res.status(201).json({ message });
});

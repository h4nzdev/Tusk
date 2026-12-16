import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Project } from '../models/Project.js';
import { Notification } from '../models/Notification.js';
import { decryptSecret } from './secret.js';

let ioInstance = null;

export function initSocket(httpServer, clientOrigin) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
      credentials: true,
    },
  });

  ioInstance.on('connection', async (socket) => {
    const auth = socket.handshake.auth || {};
    const token = String(auth.token || '').trim();
    const shareToken = String(auth.shareToken || '').trim();
    const sharePasscode = String(auth.passcode || '').trim().toUpperCase();

    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        const userId = String(payload?.sub || payload?.id || '');
        if (userId) {
          socket.data.userId = userId;
          socket.join(`user:${userId}`);
          const projects = await Project.find({
            $or: [{ owner: userId }, { collaborators: userId }],
          })
            .select('_id')
            .lean();
          for (const p of projects) {
            socket.join(`project:${p._id.toString()}`);
          }
        }
      } catch {
        /* invalid JWT — leave unauthenticated */
      }
    } else if (shareToken) {
      try {
        const project = await Project.findOne({ shareToken, shareEnabled: true }).select('+sharePasscode');
        if (project) {
          let allowed = true;
          if (project.sharePasscodeEnabled && project.sharePasscode) {
            const expected = decryptSecret(project.sharePasscode).trim().toUpperCase();
            if (expected && sharePasscode !== expected) allowed = false;
          }
          if (allowed) {
            socket.data.shareToken = shareToken;
            socket.data.projectId = project._id.toString();
            socket.join(`project:${project._id.toString()}`);
            socket.join(`client:${shareToken}`);
          }
        }
      } catch {
        /* ignore */
      }
    }

    socket.on('join:project', async (projectId) => {
      if (!socket.data.userId || !projectId) return;
      try {
        const project = await Project.findById(projectId).select('owner collaborators').lean();
        if (!project) return;
        const uid = socket.data.userId;
        const ok =
          project.owner?.toString() === uid ||
          (Array.isArray(project.collaborators) && project.collaborators.some((c) => c.toString() === uid));
        if (ok) socket.join(`project:${project._id.toString()}`);
      } catch {
        /* ignore */
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
}

export function emitToProject(projectId, event, payload) {
  if (!ioInstance || !projectId) return;
  ioInstance.to(`project:${projectId.toString()}`).emit(event, payload);
}

export function serializeNotification(doc) {
  return {
    id: doc._id.toString(),
    projectId: doc.project ? doc.project.toString() : '',
    type: doc.type || 'system',
    tone: doc.tone || 'blue',
    title: doc.title,
    body: doc.body || '',
    href: doc.href || '/overview',
    read: Boolean(doc.read),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function pushNotification({ userId, projectId = null, type = 'system', tone = 'blue', title, body = '', href = '/overview' }) {
  if (!userId || !title) return null;
  try {
    const doc = await Notification.create({
      user: userId,
      project: projectId || null,
      type,
      tone,
      title: String(title).slice(0, 140),
      body: String(body || '').slice(0, 320),
      href,
    });
    const payload = serializeNotification(doc);
    emitToUser(userId, 'notification:new', payload);
    return payload;
  } catch (err) {
    console.warn('[notification:error]', err.message);
    return null;
  }
}

export async function notifyProjectTeam(project, { excludeUserId = null, type = 'system', tone = 'blue', title, body = '', href = '' }) {
  if (!project) return;
  const ownerId = project.owner?._id?.toString?.() || project.owner?.toString?.() || '';
  const collabIds = Array.isArray(project.collaborators)
    ? project.collaborators.map((c) => c?._id?.toString?.() || c?.toString?.()).filter(Boolean)
    : [];
  const excluded = excludeUserId ? excludeUserId.toString() : '';
  const recipients = Array.from(new Set([ownerId, ...collabIds].filter((id) => id && id !== excluded)));
  const projectId = project._id?.toString?.() || project.id || '';
  const targetHref = href || (projectId ? `/projects/${projectId}` : '/overview');
  await Promise.all(
    recipients.map((uid) =>
      pushNotification({ userId: uid, projectId, type, tone, title, body, href: targetHref }),
    ),
  );
}

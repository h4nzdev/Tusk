import { asyncHandler } from '../utils/asyncHandler.js';
import { Notification } from '../models/Notification.js';
import { serializeNotification } from '../utils/socket.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const docs = await Notification.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(40);
  res.json({ notifications: docs.map(serializeNotification) });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  await Notification.updateOne(
    { _id: req.params.id, user: req.user._id },
    { $set: { read: true } },
  );
  res.json({ ok: true });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { user: req.user._id, read: false },
    { $set: { read: true } },
  );
  res.json({ ok: true });
});

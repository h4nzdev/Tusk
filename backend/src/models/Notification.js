import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    type: {
      type: String,
      enum: ['message', 'milestone', 'update', 'invite', 'task', 'system'],
      default: 'system',
    },
    tone: {
      type: String,
      enum: ['blue', 'green', 'orange', 'gray'],
      default: 'blue',
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: '', trim: true },
    href: { type: String, default: '/overview', trim: true },
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Notification = mongoose.model('Notification', notificationSchema);

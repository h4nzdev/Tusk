import mongoose from 'mongoose';

const autopilotRunSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    trigger: { type: String, enum: ['webhook', 'poll', 'manual', 'schedule'], default: 'webhook' },
    event: {
      type: String,
      enum: ['push', 'pull_request', 'weekly_digest', 'overdue_watchdog', 'stale_watchdog'],
      default: 'push',
    },
    repo: { type: String, default: '', trim: true },
    branch: { type: String, default: '', trim: true },
    commitSha: { type: String, default: '', trim: true },
    commitMessage: { type: String, default: '', trim: true },
    author: { type: String, default: '', trim: true },
    status: { type: String, enum: ['completed', 'skipped', 'failed'], default: 'completed' },
    summary: { type: String, default: '', trim: true },
    tasksCompleted: [
      {
        taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
        title: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],
    milestonesCompleted: [
      {
        milestoneId: { type: mongoose.Schema.Types.ObjectId },
        label: { type: String, default: '' },
      },
    ],
    updateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Update', default: null },
    updateTitle: { type: String, default: '' },
    updateStatus: { type: String, enum: ['', 'Draft', 'Published'], default: '' },
    aiUsed: { type: Boolean, default: false },
    error: { type: String, default: '' },
  },
  { timestamps: true },
);

export const AutopilotRun = mongoose.model('AutopilotRun', autopilotRunSchema);

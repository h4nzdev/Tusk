import mongoose from 'mongoose';

const workflowStepSchema = new mongoose.Schema(
  {
    nodeId: { type: String, required: true },
    type: { type: String, required: true },
    label: { type: String, default: '' },
    status: { type: String, enum: ['completed', 'skipped', 'failed', 'waiting'], default: 'completed' },
    outputSummary: { type: String, default: '' },
    error: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const workflowRunSchema = new mongoose.Schema(
  {
    workflow: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    triggerType: { type: String, default: 'manual' },
    status: { type: String, enum: ['running', 'waiting', 'completed', 'failed'], default: 'running' },
    steps: { type: [workflowStepSchema], default: [] },
    context: { type: mongoose.Schema.Types.Mixed, default: {} },
    summary: { type: String, default: '' },
    error: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const WorkflowRun = mongoose.model('WorkflowRun', workflowRunSchema);

import mongoose from 'mongoose';

export const WORKFLOW_NODE_TYPES = [
  'github_push',
  'pr_merged',
  'task_changed',
  'client_msg',
  'schedule',
  'if_condition',
  'ai_analyze',
  'delay',
  'complete_task',
  'client_update',
  'send_email',
  'post_chat',
  'team_alert',
  'http_webhook',
];

const workflowNodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    type: { type: String, enum: WORKFLOW_NODE_TYPES, required: true },
    label: { type: String, default: '', trim: true },
    sub: { type: String, default: '', trim: true },
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 },
    config: { type: String, default: '', trim: true },
    apiMode: { type: String, enum: ['system', 'custom'], default: 'system' },
    apiProvider: { type: String, default: '', trim: true },
    apiModel: { type: String, default: '', trim: true },
    apiEndpoint: { type: String, default: '', trim: true },
    apiKeyEncrypted: { type: String, default: '' },
  },
  { _id: false },
);

const workflowEdgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const workflowSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    enabled: { type: Boolean, default: false },
    nodes: { type: [workflowNodeSchema], default: [] },
    edges: { type: [workflowEdgeSchema], default: [] },
    lastRunAt: { type: Date, default: null },
    lastRunStatus: { type: String, enum: ['', 'running', 'waiting', 'completed', 'failed'], default: '' },
    runCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const Workflow = mongoose.model('Workflow', workflowSchema);

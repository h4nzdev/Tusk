import mongoose from 'mongoose';

const milestoneSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    done: { type: Boolean, default: false },
  },
  { _id: true },
);

const projectSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    name: { type: String, required: true, trim: true },
    clientName: { type: String, default: '', trim: true },
    clientEmail: { type: String, default: '', lowercase: true, trim: true },
    description: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Planning', 'In progress', 'Review', 'Done'],
      default: 'Planning',
    },
    repoUrl: { type: String, default: '', trim: true },
    repoSummary: { type: String, default: '', trim: true },
    milestones: [milestoneSchema],
    shareToken: { type: String, default: '', index: true },
    shareEnabled: { type: Boolean, default: false },
    shareViewOnly: { type: Boolean, default: true },
    sharePasscodeEnabled: { type: Boolean, default: false },
    sharePasscode: { type: String, default: '', select: false },
    autopilot: {
      enabled: { type: Boolean, default: false },
      branch: { type: String, default: '', trim: true },
      autoCompleteTasks: { type: Boolean, default: true },
      autoCompleteMilestones: { type: Boolean, default: true },
      clientUpdateMode: { type: String, enum: ['off', 'draft', 'publish'], default: 'draft' },
      webhookId: { type: Number, default: null },
      webhookSecret: { type: String, default: '', select: false },
      lastRunAt: { type: Date, default: null },
      lastCommitSha: { type: String, default: '' },
      weeklyDigestEnabled: { type: Boolean, default: false },
      weeklyDigestDay: { type: Number, min: 0, max: 6, default: 5 },
      weeklyDigestMode: { type: String, enum: ['draft', 'publish'], default: 'draft' },
      lastDigestWeekKey: { type: String, default: '' },
      overdueAlertsEnabled: { type: Boolean, default: true },
      lastOverdueAlertDate: { type: String, default: '' },
      staleUpdateDays: { type: Number, min: 0, max: 30, default: 7 },
      lastStaleAlertDate: { type: String, default: '' },
    },
  },
  { timestamps: true },
);

export const Project = mongoose.model('Project', projectSchema);

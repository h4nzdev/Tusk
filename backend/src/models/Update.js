import mongoose from 'mongoose';

const updateSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    milestoneId: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, trim: true },
    summary: { type: String, default: '', trim: true },
    completed: [{ type: String, trim: true }],
    inProgress: [{ type: String, trim: true }],
    blockers: [{ type: String, trim: true }],
    status: { type: String, enum: ['Draft', 'Published'], default: 'Draft' },
  },
  { timestamps: true },
);

export const Update = mongoose.model('Update', updateSchema);

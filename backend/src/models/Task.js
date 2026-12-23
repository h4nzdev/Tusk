import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    milestoneId: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    prompt: { type: String, default: null, trim: true },
    status: { type: String, enum: ['To do', 'In progress', 'In review', 'Completed', 'Done'], default: 'To do' },
    priority: { type: String, enum: ['Low', 'Medium', 'High'], default: 'Medium' },
    dueDate: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Task = mongoose.model('Task', taskSchema);

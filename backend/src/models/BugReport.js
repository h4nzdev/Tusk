import mongoose from 'mongoose';

const bugReportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    details: { type: String, required: true, trim: true },
    status: { type: String, enum: ['open', 'in review', 'fixed', 'closed'], default: 'open' },
    priority: { type: String, enum: ['Low', 'Medium', 'High'], default: 'Medium' },
    adminNote: { type: String, default: '', trim: true },
  },
  { timestamps: true },
);

export const BugReport = mongoose.model('BugReport', bugReportSchema);

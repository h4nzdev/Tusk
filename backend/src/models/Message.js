import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    senderRole: { type: String, enum: ['developer', 'client'], required: true },
    senderName: { type: String, default: '', trim: true },
    text: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

export const Message = mongoose.model('Message', messageSchema);

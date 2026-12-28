import mongoose from 'mongoose';

const toolCanvasSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['canvas', 'diagram', 'docs'],
      default: 'canvas',
      index: true,
    },
    name: {
      type: String,
      default: 'Untitled Canvas',
      trim: true,
      maxlength: 120,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: true },
);

export const ToolCanvas = mongoose.model('ToolCanvas', toolCanvasSchema);

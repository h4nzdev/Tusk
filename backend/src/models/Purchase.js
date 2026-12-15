import mongoose from 'mongoose';

const purchaseSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    email: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, default: '', trim: true },
    plan: { type: String, default: 'Tusk Complete' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'PHP' },
    method: { type: String, default: 'PayMongo (mock)' },
    reference: { type: String, default: '', trim: true },
    status: { type: String, enum: ['paid', 'pending', 'refunded'], default: 'paid' },
  },
  { timestamps: true },
);

export const Purchase = mongoose.model('Purchase', purchaseSchema);

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['developer', 'client', 'admin'], default: 'developer' },
    plan: { type: String, enum: ['free', 'paid'], default: 'free' },
    isActive: { type: Boolean, default: true },
    githubUsername: { type: String, default: '', trim: true },
    githubAccessToken: { type: String, default: '', select: false },
    googleId: { type: String, default: '', index: true },
    avatar: { type: String, default: '' },
    aiUsageDate: { type: String, default: '' },
    aiUsageCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    plan: this.plan,
    isActive: this.isActive,
    githubUsername: this.githubUsername || '',
    githubConnected: Boolean(this.githubUsername),
    googleConnected: Boolean(this.googleId),
    avatar: this.avatar || '',
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);

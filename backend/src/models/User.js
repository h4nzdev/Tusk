import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, default: '', lowercase: true, trim: true, index: true },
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
    groqApiKey: { type: String, default: '', select: false },
    groqKeyConfigured: { type: Boolean, default: false },
    aiModules: {
      chat: { type: Boolean, default: true },
      commitChecks: { type: Boolean, default: true },
      taskDrafting: { type: Boolean, default: true },
      repoAnalysis: { type: Boolean, default: true },
      clientPortalAi: { type: Boolean, default: true },
    },
    emailNotifications: { type: Boolean, default: true },
    passcodeHash: { type: String, default: '', select: false },
    passcodeEnabled: { type: Boolean, default: false },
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
  const today = new Date().toISOString().slice(0, 10);
  const limit = Math.max(1, Number(process.env.AI_DAILY_LIMIT || 5));
  const used = this.aiUsageDate === today ? Number(this.aiUsageCount || 0) : 0;
  const byok = Boolean(this.groqKeyConfigured);
  const unlimited = byok || this.role === 'admin';
  return {
    id: this._id.toString(),
    name: this.name,
    username: this.username || '',
    email: this.email,
    role: this.role,
    plan: this.plan,
    isActive: this.isActive,
    githubUsername: this.githubUsername || '',
    githubConnected: Boolean(this.githubUsername),
    googleConnected: Boolean(this.googleId),
    groqKeyConfigured: byok,
    aiModules: {
      chat: this.aiModules?.chat !== false,
      commitChecks: this.aiModules?.commitChecks !== false,
      taskDrafting: this.aiModules?.taskDrafting !== false,
      repoAnalysis: this.aiModules?.repoAnalysis !== false,
      clientPortalAi: this.aiModules?.clientPortalAi !== false,
    },
    emailNotifications: this.emailNotifications !== false,
    passcodeEnabled: Boolean(this.passcodeEnabled),
    aiUsage: {
      used: unlimited ? used : Math.min(used, limit),
      limit: unlimited ? null : limit,
      remaining: unlimited ? null : Math.max(0, limit - used),
      byok,
      unlimited,
    },
    avatar: this.avatar || '',
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);

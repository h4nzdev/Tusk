import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { Purchase } from '../models/Purchase.js';
import { SiteConfig } from '../models/SiteConfig.js';

const DEFAULT_LAUNCH = {
  launchDate: '2026-12-31T23:59:59+08:00',
  launchLabel: 'Public launch',
  launchEnabled: true,
};

function getAdminCredentials() {
  return {
    email: String(process.env.ADMIN_EMAIL || 'admin@tusk.local').trim().toLowerCase(),
    password: String(process.env.ADMIN_PASSWORD || 'admin123'),
  };
}

export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new AppError('Admin access required.', 403));
  }
  return next();
}

export const adminLogin = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) {
    throw new AppError('Admin email and password are required.', 400);
  }

  const configured = getAdminCredentials();
  let admin = await User.findOne({ email }).select('+password');

  // Auto-seed the configured dev admin account in MongoDB if it doesn't exist yet
  if (!admin && email === configured.email && password === configured.password) {
    admin = await User.create({
      name: 'Tusk Admin',
      username: 'admin',
      email: configured.email,
      password: configured.password,
      role: 'admin',
      plan: 'paid',
    });
  } else {
    if (!admin || admin.role !== 'admin') {
      throw new AppError('Wrong admin email or password.', 401);
    }
    const ok = await admin.comparePassword(password);
    if (!ok) {
      throw new AppError('Wrong admin email or password.', 401);
    }
  }

  const token = signToken(admin);
  res.json({ token, admin: admin.toSafeObject() });
});

export const listAdminUsers = asyncHandler(async (_req, res) => {
  const [users, projectCounts] = await Promise.all([
    User.find({}).sort({ createdAt: -1 }),
    Project.aggregate([{ $group: { _id: '$owner', count: { $sum: 1 } } }]),
  ]);

  const countMap = new Map(projectCounts.map((item) => [String(item._id), item.count]));
  res.json({
    users: users.map((u) => ({
      ...u.toSafeObject(),
      projectCount: countMap.get(u._id.toString()) || 0,
    })),
  });
});

export const setUserPlan = asyncHandler(async (req, res) => {
  const plan = req.body.plan === 'paid' ? 'paid' : 'free';
  const user = await User.findByIdAndUpdate(req.params.id, { plan }, { new: true });
  if (!user) throw new AppError('User not found.', 404);
  res.json({ user: user.toSafeObject() });
});

export const deleteAdminUser = asyncHandler(async (req, res) => {
  const targetId = String(req.params.id || '').trim();
  if (!targetId) throw new AppError('User ID is required.', 400);
  if (targetId === req.user._id.toString()) {
    throw new AppError('You cannot delete the currently signed-in admin account.', 400);
  }

  const target = await User.findById(targetId);
  if (!target) throw new AppError('User not found.', 404);

  const ownedProjects = await Project.find({ owner: target._id }).select('_id').lean();
  const ownedProjectIds = ownedProjects.map((p) => p._id);

  await Promise.all([
    ownedProjectIds.length ? Task.deleteMany({ project: { $in: ownedProjectIds } }) : null,
    ownedProjectIds.length ? Update.deleteMany({ project: { $in: ownedProjectIds } }) : null,
    ownedProjectIds.length ? Message.deleteMany({ project: { $in: ownedProjectIds } }) : null,
    Task.deleteMany({ owner: target._id }),
    Update.deleteMany({ owner: target._id }),
    Project.deleteMany({ owner: target._id }),
    Project.updateMany({ collaborators: target._id }, { $pull: { collaborators: target._id } }),
    Purchase.deleteMany({ user: target._id }),
    target.deleteOne(),
  ]);

  res.json({ ok: true, deletedId: targetId, email: target.email });
});

export const listAdminPurchases = asyncHandler(async (_req, res) => {
  const purchases = await Purchase.find({})
    .populate('user', 'name email username')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ purchases });
});

export const getLaunchConfig = asyncHandler(async (_req, res) => {
  const doc = await SiteConfig.findOne({ key: 'default' }).lean();
  res.json({
    launchDate: doc?.launchDate || DEFAULT_LAUNCH.launchDate,
    launchLabel: doc?.launchLabel || DEFAULT_LAUNCH.launchLabel,
    launchEnabled: doc ? doc.launchEnabled !== false : DEFAULT_LAUNCH.launchEnabled,
  });
});

export const updateLaunchConfig = asyncHandler(async (req, res) => {
  const rawDate = String(req.body.launchDate || '').trim();
  const parsed = new Date(rawDate);
  if (!rawDate || Number.isNaN(parsed.getTime())) {
    throw new AppError('Enter a valid launch date and time.', 400);
  }
  const launchLabel = String(req.body.launchLabel || 'Public launch').trim().slice(0, 60) || 'Public launch';
  const launchEnabled = req.body.launchEnabled !== false;

  const doc = await SiteConfig.findOneAndUpdate(
    { key: 'default' },
    { key: 'default', launchDate: parsed.toISOString(), launchLabel, launchEnabled },
    { upsert: true, new: true },
  );

  res.json({
    launchDate: doc.launchDate,
    launchLabel: doc.launchLabel,
    launchEnabled: doc.launchEnabled,
  });
});

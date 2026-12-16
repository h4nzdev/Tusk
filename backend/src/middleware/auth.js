import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { User } from '../models/User.js';

export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return next(new AppError('Please sign in first.', 401));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('-password');
    if (!user) {
      return next(new AppError('User not found.', 401));
    }
    req.user = user;
    next();
  } catch {
    next(new AppError('Your session is not valid. Please sign in again.', 401));
  }
}

export function requireRole(...roles) {
  return function roleGuard(req, _res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError('You do not have access to this action.', 403));
    }
    next();
  };
}

export function requirePaidPlan(req, _res, next) {
  if (!req.user || (req.user.plan !== 'paid' && req.user.role !== 'admin')) {
    return next(
      new AppError('This feature requires Tusk Complete (₱99 one-time). Upgrade to unlock.', 403),
    );
  }
  return next();
}

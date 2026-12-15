import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { User } from '../models/User.js';

function safeUser(user) {
  return user.toSafeObject();
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required.', 400);
  }
  if (String(password).length < 6) {
    throw new AppError('Password must be at least 6 characters.', 400);
  }

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) {
    throw new AppError('This email is already used.', 409);
  }

  const safeRole = role === 'client' ? 'client' : 'developer';
  const user = await User.create({ name, email, password, role: safeRole });
  const token = signToken(user);

  res.status(201).json({ token, user: safeUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  if (!user) {
    throw new AppError('Wrong email or password.', 401);
  }

  const ok = await user.comparePassword(password);
  if (!ok) {
    throw new AppError('Wrong email or password.', 401);
  }

  const token = signToken(user);
  res.json({ token, user: safeUser(user) });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: safeUser(req.user) });
});

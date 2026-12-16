import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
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

function getGoogleCallbackUrl() {
  return process.env.GOOGLE_CALLBACK_URL || `http://localhost:${process.env.PORT || 5000}/api/auth/google/callback`;
}

function getClientOrigin() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
}

export const getGoogleAuthUrl = asyncHandler(async (_req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(
      'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env.',
      503,
    );
  }

  const state = jwt.sign({ purpose: 'google-oauth' }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: getGoogleCallbackUrl(),
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
  });

  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

export const googleCallback = asyncHandler(async (req, res) => {
  const origin = getClientOrigin();
  const { code, state, error: oauthError } = req.query;

  if (oauthError || !code) {
    return res.redirect(`${origin}/?auth_error=${encodeURIComponent(String(oauthError || 'cancelled'))}`);
  }

  try {
    const payload = jwt.verify(String(state || ''), process.env.JWT_SECRET);
    if (payload?.purpose !== 'google-oauth') throw new Error('bad state');
  } catch {
    return res.redirect(`${origin}/?auth_error=invalid_state`);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: getGoogleCallbackUrl(),
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData?.access_token) {
      return res.redirect(`${origin}/?auth_error=token_exchange_failed`);
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const info = await userRes.json();
    if (!userRes.ok || !info?.email || info.email_verified === false) {
      return res.redirect(`${origin}/?auth_error=email_not_verified`);
    }

    const email = String(info.email).toLowerCase();
    const googleId = String(info.sub || '');
    let user = await User.findOne({ $or: [{ googleId }, { email }] });
    if (user) {
      let dirty = false;
      if (googleId && !user.googleId) {
        user.googleId = googleId;
        dirty = true;
      }
      if (info.picture && !user.avatar) {
        user.avatar = info.picture;
        dirty = true;
      }
      if (dirty) await user.save();
    } else {
      user = await User.create({
        name: info.name || email.split('@')[0],
        email,
        password: crypto.randomBytes(32).toString('hex'),
        role: 'developer',
        googleId,
        avatar: info.picture || '',
      });
    }

    const token = signToken(user);
    return res.redirect(`${origin}/#oauth_token=${encodeURIComponent(token)}`);
  } catch {
    return res.redirect(`${origin}/?auth_error=google_signin_failed`);
  }
});

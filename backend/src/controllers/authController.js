import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { encryptSecret } from '../utils/secret.js';
import { getMailProviderStatus, sendTestNotificationEmail } from '../utils/mailer.js';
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
  res.json({ user: safeUser(req.user), mail: getMailProviderStatus() });
});

export const updateNotifications = asyncHandler(async (req, res) => {
  const enabled = Boolean(req.body.emailNotifications);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { emailNotifications: enabled },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const updateAiModules = asyncHandler(async (req, res) => {
  const allowed = ['chat', 'commitChecks', 'taskDrafting', 'repoAnalysis', 'clientPortalAi'];
  const current = {
    chat: req.user.aiModules?.chat !== false,
    commitChecks: req.user.aiModules?.commitChecks !== false,
    taskDrafting: req.user.aiModules?.taskDrafting !== false,
    repoAnalysis: req.user.aiModules?.repoAnalysis !== false,
    clientPortalAi: req.user.aiModules?.clientPortalAi !== false,
  };
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) {
      current[key] = Boolean(req.body[key]);
    }
  }
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { aiModules: current },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const setUsername = asyncHandler(async (req, res) => {
  const raw = String(req.body.username || '').trim().replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._-]{3,24}$/.test(raw)) {
    throw new AppError('Username must be 3–24 characters using letters, numbers, dots, underscores, or hyphens.', 400);
  }
  const taken = await User.findOne({ username: raw, _id: { $ne: req.user._id } });
  if (taken) {
    throw new AppError(`@${raw} is already taken. Try another username.`, 409);
  }
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { username: raw },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const setPasscode = asyncHandler(async (req, res) => {
  const pin = String(req.body.passcode || '').trim();
  if (!/^\d{4,6}$/.test(pin)) {
    throw new AppError('Passcode must be 4 to 6 digits (numbers only).', 400);
  }
  const hash = await bcrypt.hash(pin, 10);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { passcodeHash: hash, passcodeEnabled: true },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const verifyPasscode = asyncHandler(async (req, res) => {
  const pin = String(req.body.passcode || '').trim();
  if (!/^\d{4,6}$/.test(pin)) {
    throw new AppError('Enter your 4 to 6 digit passcode.', 400);
  }
  const user = await User.findById(req.user._id).select('+passcodeHash');
  if (!user || !user.passcodeEnabled || !user.passcodeHash) {
    return res.json({ ok: true });
  }
  const ok = await bcrypt.compare(pin, user.passcodeHash);
  if (!ok) {
    throw new AppError('Incorrect passcode. Please try again.', 401);
  }
  res.json({ ok: true });
});

export const removePasscode = asyncHandler(async (req, res) => {
  const pin = String(req.body.passcode || '').trim();
  const userWithHash = await User.findById(req.user._id).select('+passcodeHash');
  if (userWithHash?.passcodeEnabled && userWithHash.passcodeHash) {
    if (!pin) throw new AppError('Enter your current passcode to remove it.', 400);
    const ok = await bcrypt.compare(pin, userWithHash.passcodeHash);
    if (!ok) throw new AppError('Incorrect current passcode.', 401);
  }
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { passcodeHash: '', passcodeEnabled: false },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const sendTestEmail = asyncHandler(async (req, res) => {
  const status = getMailProviderStatus();
  if (!status.configured) {
    throw new AppError(
      'Email provider is not configured yet. Add SMTP_USER & SMTP_PASS (Gmail App Password) or RESEND_API_KEY in backend/.env.',
      503,
    );
  }
  const result = await sendTestNotificationEmail({
    to: req.user.email,
    name: req.user.name,
  });
  res.json({ ok: true, to: req.user.email, provider: result.provider });
});

export const setGroqKey = asyncHandler(async (req, res) => {
  const key = String(req.body.apiKey || '').trim();
  if (!key || !key.startsWith('gsk_') || key.length < 20) {
    throw new AppError('Enter a valid Groq API key (starts with gsk_).', 400);
  }
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { groqApiKey: encryptSecret(key), groqKeyConfigured: true },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

export const removeGroqKey = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { groqApiKey: '', groqKeyConfigured: false },
    { new: true },
  );
  res.json({ user: safeUser(user) });
});

function getGoogleCallbackUrl() {
  return process.env.GOOGLE_CALLBACK_URL || `http://localhost:${process.env.PORT || 5000}/api/auth/google/callback`;
}

function getClientOrigin() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
}

export const getGoogleAuthUrl = asyncHandler(async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(
      'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env.',
      503,
    );
  }

  const mode = req.query.mode === 'popup' ? 'popup' : 'redirect';
  const state = jwt.sign({ purpose: 'google-oauth', mode }, process.env.JWT_SECRET, { expiresIn: '10m' });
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

  let isPopup = false;
  let stateValid = false;
  try {
    const payload = jwt.verify(String(state || ''), process.env.JWT_SECRET);
    if (payload?.purpose === 'google-oauth') {
      stateValid = true;
      isPopup = payload.mode === 'popup';
    }
  } catch {
    stateValid = false;
  }

  const popupQuery = isPopup ? '&oauth_popup=1' : '';

  if (oauthError || !code) {
    return res.redirect(`${origin}/?auth_error=${encodeURIComponent(String(oauthError || 'cancelled'))}${popupQuery}`);
  }

  if (!stateValid) {
    return res.redirect(`${origin}/?auth_error=invalid_state${popupQuery}`);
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
      return res.redirect(`${origin}/?auth_error=token_exchange_failed${popupQuery}`);
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const info = await userRes.json();
    if (!userRes.ok || !info?.email || info.email_verified === false) {
      return res.redirect(`${origin}/?auth_error=email_not_verified${popupQuery}`);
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
    return res.redirect(`${origin}/#oauth_token=${encodeURIComponent(token)}${popupQuery}`);
  } catch {
    return res.redirect(`${origin}/?auth_error=google_signin_failed${popupQuery}`);
  }
});

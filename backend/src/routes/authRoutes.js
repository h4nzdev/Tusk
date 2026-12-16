import { Router } from 'express';
import {
  getGoogleAuthUrl,
  googleCallback,
  login,
  me,
  register,
  removeGroqKey,
  removePasscode,
  sendTestEmail,
  setGroqKey,
  setPasscode,
  setUsername,
  updateAiModules,
  updateNotifications,
  verifyPasscode,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, me);
router.put('/groq-key', requireAuth, setGroqKey);
router.delete('/groq-key', requireAuth, removeGroqKey);
router.put('/username', requireAuth, setUsername);
router.put('/passcode', requireAuth, setPasscode);
router.post('/passcode/verify', requireAuth, verifyPasscode);
router.delete('/passcode', requireAuth, removePasscode);
router.patch('/notifications', requireAuth, updateNotifications);
router.patch('/ai-modules', requireAuth, updateAiModules);
router.post('/test-email', requireAuth, sendTestEmail);
router.get('/google/url', getGoogleAuthUrl);
router.get('/google/callback', googleCallback);

export default router;

import { Router } from 'express';
import { getGoogleAuthUrl, googleCallback, login, me, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, me);
router.get('/google/url', getGoogleAuthUrl);
router.get('/google/callback', googleCallback);

export default router;

import { Router } from 'express';
import {
  disconnect,
  getActivity,
  getConnectUrl,
  listRepos,
  oauthCallback,
} from '../controllers/githubController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.get('/callback', oauthCallback);
router.use(requireAuth);
router.get('/connect-url', getConnectUrl);
router.delete('/disconnect', disconnect);
router.get('/repos', listRepos);
router.get('/activity', requirePaidPlan, getActivity);

export default router;

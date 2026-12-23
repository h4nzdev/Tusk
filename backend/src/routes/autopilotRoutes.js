import { Router } from 'express';
import {
  getAutopilot,
  githubWebhook,
  registerGithubWebhook,
  runDigestNow,
  runNow,
  runWatchdogsNow,
  updateAutopilot,
} from '../controllers/autopilotController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.post('/webhook/github', githubWebhook);
router.use(requireAuth, requirePaidPlan);
router.get('/:projectId', getAutopilot);
router.patch('/:projectId', updateAutopilot);
router.post('/:projectId/webhook', registerGithubWebhook);
router.post('/:projectId/run', runNow);
router.post('/:projectId/digest', runDigestNow);
router.post('/:projectId/watchdogs', runWatchdogsNow);

export default router;

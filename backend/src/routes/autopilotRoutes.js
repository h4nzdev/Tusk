import { Router } from 'express';
import {
  getAutopilot,
  githubWebhook,
  registerGithubWebhook,
  runNow,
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

export default router;

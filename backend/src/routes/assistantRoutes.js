import { Router } from 'express';
import { analyzeRepo, chat, draftAgentPrompt, draftTask, draftTasks } from '../controllers/assistantController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.post('/chat', chat);
router.post('/draft-task', draftTask);
router.post('/draft-tasks', draftTasks);
router.post('/draft-agent-prompt', draftAgentPrompt);
router.post('/analyze-repo', analyzeRepo);

export default router;

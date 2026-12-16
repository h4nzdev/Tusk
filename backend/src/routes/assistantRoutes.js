import { Router } from 'express';
import { chat, draftTask, draftTasks } from '../controllers/assistantController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.post('/chat', chat);
router.post('/draft-task', draftTask);
router.post('/draft-tasks', draftTasks);

export default router;

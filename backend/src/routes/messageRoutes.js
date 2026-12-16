import { Router } from 'express';
import { createMessage, listMessages } from '../controllers/messageController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/:projectId', listMessages);
router.post('/:projectId', requirePaidPlan, createMessage);

export default router;

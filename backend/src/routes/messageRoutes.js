import { Router } from 'express';
import { createMessage, listMessages } from '../controllers/messageController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/:projectId', listMessages);
router.post('/:projectId', createMessage);

export default router;

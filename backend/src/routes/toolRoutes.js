import { Router } from 'express';
import { getToolCanvasByUser, saveToolCanvas } from '../controllers/toolController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/save', requireAuth, saveToolCanvas);
router.get('/:userId', requireAuth, getToolCanvasByUser);

export default router;

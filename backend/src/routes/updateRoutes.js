import { Router } from 'express';
import { createUpdate, deleteUpdate, listUpdates, updateUpdate } from '../controllers/updateController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listUpdates);
router.post('/', requirePaidPlan, createUpdate);
router.patch('/:id', requirePaidPlan, updateUpdate);
router.delete('/:id', requirePaidPlan, deleteUpdate);

export default router;

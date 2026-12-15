import { Router } from 'express';
import { createUpdate, deleteUpdate, listUpdates, updateUpdate } from '../controllers/updateController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listUpdates);
router.post('/', createUpdate);
router.patch('/:id', updateUpdate);
router.delete('/:id', deleteUpdate);

export default router;

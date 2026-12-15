import { Router } from 'express';
import { createBugReport, listBugReports, updateBugReport } from '../controllers/bugController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, createBugReport);
router.get('/', requireAuth, requireRole('admin'), listBugReports);
router.patch('/:id', requireAuth, requireRole('admin'), updateBugReport);

export default router;

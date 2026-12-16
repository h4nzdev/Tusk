import { Router } from 'express';
import { createManyTasks, createTask, deleteManyTasks, deleteTask, listTasks, updateTask } from '../controllers/taskController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listTasks);
router.post('/', requirePaidPlan, createTask);
router.post('/bulk', requirePaidPlan, createManyTasks);
router.post('/bulk-delete', requirePaidPlan, deleteManyTasks);
router.patch('/:id', requirePaidPlan, updateTask);
router.delete('/:id', requirePaidPlan, deleteTask);

export default router;

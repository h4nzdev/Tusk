import { Router } from 'express';
import { createManyTasks, createTask, deleteTask, listTasks, updateTask } from '../controllers/taskController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listTasks);
router.post('/', requirePaidPlan, createTask);
router.post('/bulk', requirePaidPlan, createManyTasks);
router.patch('/:id', requirePaidPlan, updateTask);
router.delete('/:id', requirePaidPlan, deleteTask);

export default router;

import { Router } from 'express';
import { createManyTasks, createTask, deleteTask, listTasks, updateTask } from '../controllers/taskController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listTasks);
router.post('/', createTask);
router.post('/bulk', createManyTasks);
router.patch('/:id', updateTask);
router.delete('/:id', deleteTask);

export default router;

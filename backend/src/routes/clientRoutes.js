import { Router } from 'express';
import {
  addSharedMilestone,
  addSharedTasks,
  clientAssistantChat,
  clientDraftTasks,
  getSharedProject,
  postSharedMessage,
  updateSharedMilestone,
  updateSharedTask,
} from '../controllers/clientController.js';

const router = Router();

router.get('/:token', getSharedProject);
router.post('/:token/messages', postSharedMessage);
router.post('/:token/milestones', addSharedMilestone);
router.patch('/:token/milestones/:milestoneId', updateSharedMilestone);
router.post('/:token/tasks', addSharedTasks);
router.patch('/:token/tasks/:taskId', updateSharedTask);
router.post('/:token/assistant', clientAssistantChat);
router.post('/:token/draft-tasks', clientDraftTasks);

export default router;

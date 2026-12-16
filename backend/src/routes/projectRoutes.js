import { Router } from 'express';
import {
  addMilestone,
  createProject,
  deleteProject,
  getProject,
  inviteCollaborator,
  listProjects,
  removeCollaborator,
  removeMilestone,
  reorderMilestones,
  toggleMilestone,
  updateProject,
} from '../controllers/projectController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/', listProjects);
router.post('/', createProject);
router.get('/:id', getProject);
router.patch('/:id', updateProject);
router.delete('/:id', deleteProject);
router.post('/:id/milestones', addMilestone);
router.patch('/:id/milestones/reorder', reorderMilestones);
router.patch('/:id/milestones/:milestoneId/toggle', toggleMilestone);
router.delete('/:id/milestones/:milestoneId', removeMilestone);
router.post('/:id/collaborators', requirePaidPlan, inviteCollaborator);
router.delete('/:id/collaborators/:userId', requirePaidPlan, removeCollaborator);

export default router;

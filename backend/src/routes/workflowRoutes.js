import { Router } from 'express';
import {
  createWorkflow,
  deleteWorkflow,
  listWorkflowRuns,
  listWorkflows,
  runWorkflowNow,
  updateWorkflow,
} from '../controllers/workflowController.js';
import { requireAuth, requirePaidPlan } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requirePaidPlan);
router.get('/', listWorkflows);
router.post('/', createWorkflow);
router.patch('/:id', updateWorkflow);
router.delete('/:id', deleteWorkflow);
router.post('/:id/run', runWorkflowNow);
router.get('/:id/runs', listWorkflowRuns);

export default router;

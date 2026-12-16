import { Router } from 'express';
import {
  adminLogin,
  deleteAdminUser,
  getLaunchConfig,
  listAdminPurchases,
  listAdminUsers,
  requireAdmin,
  setUserPlan,
  updateLaunchConfig,
} from '../controllers/adminController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/login', adminLogin);
router.get('/launch', getLaunchConfig);
router.use(requireAuth, requireAdmin);
router.put('/launch', updateLaunchConfig);
router.get('/users', listAdminUsers);
router.patch('/users/:id/plan', setUserPlan);
router.delete('/users/:id', deleteAdminUser);
router.get('/purchases', listAdminPurchases);

export default router;

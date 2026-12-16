import { Router } from 'express';
import {
  createCheckout,
  listMyPurchases,
  verifyPurchase,
  webhook,
} from '../controllers/paymentController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/webhook', webhook);
router.use(requireAuth);
router.get('/mine', listMyPurchases);
router.post('/checkout', createCheckout);
router.post('/verify/:purchaseId', verifyPurchase);

export default router;

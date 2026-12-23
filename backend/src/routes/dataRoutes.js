import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { createDataController } from '../controllers/dataController.js';

export function createDataRouter({ authMiddleware = requireAuth, models } = {}) {
  const router = Router();
  const controller = createDataController(models);

  router.use(authMiddleware);
  router.get('/export', controller.exportData);
  router.post('/import', controller.importData);

  return router;
}

export default createDataRouter();

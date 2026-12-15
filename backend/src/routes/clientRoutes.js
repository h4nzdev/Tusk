import { Router } from 'express';
import { getSharedProject, postSharedMessage } from '../controllers/clientController.js';

const router = Router();

router.get('/:token', getSharedProject);
router.post('/:token/messages', postSharedMessage);

export default router;

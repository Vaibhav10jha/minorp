import { Router } from 'express';
import { getSettings, updateSettings, getAuditLogs } from '../controllers/settingsController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', getSettings);
router.put('/', authorize('owner'), updateSettings);
router.get('/audit-logs', authorize('owner'), getAuditLogs);

export default router;

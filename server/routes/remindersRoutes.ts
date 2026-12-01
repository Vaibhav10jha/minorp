import { Router } from 'express';
import {
  getOverdueAndReminders,
  triggerReminderScheduler,
} from '../controllers/whatsappController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', getOverdueAndReminders);
router.post('/run', authorize('owner', 'manager', 'accountant'), triggerReminderScheduler);

export default router;

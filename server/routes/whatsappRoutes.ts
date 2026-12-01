import { Router } from 'express';
import {
  verifyWebhook,
  receiveWebhook,
  sendManualReminder,
} from '../controllers/whatsappController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

// Public Meta WhatsApp Cloud API Webhook endpoints (verified by token & HMAC-SHA256 signature)
router.get('/webhook', verifyWebhook);
router.post('/webhook', receiveWebhook);

// Protected manual send/resend endpoint
router.post('/send', authenticate, authorize('owner', 'manager', 'accountant'), sendManualReminder);

export default router;

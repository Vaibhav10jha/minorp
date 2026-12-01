import { Router } from 'express';
import { listPayments, createPayment } from '../controllers/paymentsController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', listPayments);
router.post('/', authorize('owner', 'manager', 'accountant', 'billing_staff'), createPayment);

export default router;

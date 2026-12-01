import { Router } from 'express';
import {
  listDeliveries,
  createDelivery,
  recordPartialDelivery,
} from '../controllers/deliveriesController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', listDeliveries);
router.post('/', authorize('owner', 'manager', 'billing_staff'), createDelivery);
router.patch('/:id', authorize('owner', 'manager', 'billing_staff'), recordPartialDelivery);

export default router;

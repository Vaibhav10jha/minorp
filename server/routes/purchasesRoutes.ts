import { Router } from 'express';
import { listPurchases, createPurchase, returnPurchase } from '../controllers/purchasesController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate, authorize('owner', 'manager', 'accountant'));

router.get('/', listPurchases);
router.post('/', authorize('owner', 'manager'), createPurchase);
router.post('/:id/return', authorize('owner', 'manager'), returnPurchase);

export default router;

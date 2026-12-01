import { Router } from 'express';
import { listSales, getSaleById, createSale, returnSale } from '../controllers/salesController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', listSales);
router.get('/:id', getSaleById);
router.post('/', authorize('owner', 'manager', 'billing_staff'), createSale);
router.post('/:id/return', authorize('owner', 'manager'), returnSale);

export default router;

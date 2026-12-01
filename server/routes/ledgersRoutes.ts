import { Router } from 'express';
import {
  getCustomerLedger,
  addCustomerAdjustment,
  getSupplierLedger,
} from '../controllers/ledgersController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/customer/:customerId', getCustomerLedger);
router.post('/customer/adjustment', authorize('owner', 'accountant'), addCustomerAdjustment);
router.get('/supplier/:supplierId', authorize('owner', 'manager', 'accountant'), getSupplierLedger);

export default router;

import { Router } from 'express';
import {
  listSuppliers,
  createSupplier,
  getSupplierProfile,
  updateSupplier,
  deleteSupplier,
} from '../controllers/suppliersController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate, authorize('owner', 'manager', 'accountant'));

router.get('/', listSuppliers);
router.get('/:id', getSupplierProfile);
router.post('/', authorize('owner', 'manager'), createSupplier);
router.put('/:id', authorize('owner', 'manager'), updateSupplier);
router.delete('/:id', authorize('owner', 'manager'), deleteSupplier);

export default router;

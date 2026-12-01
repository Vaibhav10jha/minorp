import { Router } from 'express';
import {
  listCustomers,
  createCustomer,
  getCustomerProfile,
  updateCustomer,
  deleteCustomer,
} from '../controllers/customersController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', listCustomers);
router.get('/:id', getCustomerProfile);
router.post('/', authorize('owner', 'manager', 'billing_staff'), createCustomer);
router.put('/:id', authorize('owner', 'manager', 'billing_staff'), updateCustomer);
router.delete('/:id', authorize('owner', 'manager'), deleteCustomer);

export default router;

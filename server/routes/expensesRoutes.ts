import { Router } from 'express';
import { listExpenses, createExpense, deleteExpense } from '../controllers/expensesController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate, authorize('owner', 'manager', 'accountant'));

router.get('/', listExpenses);
router.post('/', createExpense);
router.delete('/:id', authorize('owner', 'accountant'), deleteExpense);

export default router;

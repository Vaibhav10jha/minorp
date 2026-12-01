import { Router } from 'express';
import {
  getDashboardData,
  getComprehensiveReports,
  globalSearch,
} from '../controllers/reportsController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/dashboard', getDashboardData);
router.get('/comprehensive', authorize('owner', 'manager', 'accountant'), getComprehensiveReports);
router.get('/search', globalSearch);

export default router;

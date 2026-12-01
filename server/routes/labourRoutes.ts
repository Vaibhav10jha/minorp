import { Router } from 'express';
import {
  listLabourers,
  createLabourer,
  updateLabourer,
  getLabourerWorkAndLedger,
  listAllWorkLogs,
  recordLabourPayout,
  logManualLabourWork,
} from '../controllers/labourController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

// Billing staff also need to read active labourers at invoice creation time
router.get('/labourers', authorize('owner', 'manager', 'billing_staff', 'accountant'), listLabourers);
router.post('/labourers', authorize('owner', 'manager'), createLabourer);
router.put('/labourers/:id', authorize('owner', 'manager'), updateLabourer);
router.get('/labourers/:id/ledger', authorize('owner', 'manager', 'accountant'), getLabourerWorkAndLedger);

router.get('/work-logs', authorize('owner', 'manager', 'accountant'), listAllWorkLogs);
router.post('/work-logs', authorize('owner', 'manager'), logManualLabourWork);
router.post('/payouts', authorize('owner', 'accountant'), recordLabourPayout);

export default router;

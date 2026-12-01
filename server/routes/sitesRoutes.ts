import { Router } from 'express';
import { listSites, createSite, updateSite } from '../controllers/sitesController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', listSites);
router.post('/', authorize('owner', 'manager', 'billing_staff'), createSite);
router.put('/:id', authorize('owner', 'manager'), updateSite);

export default router;

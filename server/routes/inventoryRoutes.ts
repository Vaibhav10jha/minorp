import { Router } from 'express';
import { getInventoryOverview, adjustInventoryStock } from '../controllers/productsController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', getInventoryOverview);
router.post('/adjust', authorize('owner', 'manager'), adjustInventoryStock);

export default router;

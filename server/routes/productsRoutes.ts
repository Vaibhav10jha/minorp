import { Router } from 'express';
import {
  listCategories,
  createCategory,
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  getProductHistory,
} from '../controllers/productsController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/categories', listCategories);
router.post('/categories', authorize('owner', 'manager'), createCategory);
router.get('/', listProducts);
router.get('/:id/history', getProductHistory);
router.post('/', authorize('owner', 'manager'), createProduct);
router.put('/:id', authorize('owner', 'manager'), updateProduct);
router.delete('/:id', authorize('owner', 'manager'), deleteProduct);

export default router;

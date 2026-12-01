import { Router } from 'express';
import { listUsers, createUser, updateUser } from '../controllers/usersController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate, authorize('owner'));

router.get('/', listUsers);
router.post('/', createUser);
router.put('/:id', updateUser);

export default router;

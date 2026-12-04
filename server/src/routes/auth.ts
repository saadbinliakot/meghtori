import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { register, login, logout, me, updateMe } from '../controllers/authController';

const router = Router();

router.post('/auth/register', register);
router.post('/auth/login', login);
router.post('/auth/logout', requireAuth, logout);
router.get('/auth/me', requireAuth, me);
router.patch('/users/me', requireAuth, updateMe);

export default router;

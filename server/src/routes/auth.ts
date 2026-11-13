import { Router, Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { registerUser, loginUser, updateProfile } from '../services/authService';
import { requireAuth } from '../middleware/auth';
import User from '../models/User';

const router = Router();

// POST /auth/register
router.post('/auth/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, role } = req.body as { name: string; email: string; password: string; role: 'traveller' | 'operator' };
    if (!name || !email || !password) {
      res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'name, email and password required' } });
      return;
    }
    const user = await registerUser(name, email, password, role ?? 'traveller');
    res.status(201).json({ id: user._id, name: user.name, email: user.email, role: user.role });
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /auth/login
router.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    if (!email || !password) {
      res.status(400).json({ error: { code: 'MISSING_FIELDS', message: 'email and password required' } });
      return;
    }
    const { user, token } = await loginUser(email, password);
    res
      .cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 })
      .json({ id: user._id, name: user.name, email: user.email, role: user.role, language: user.language });
  } catch (err: unknown) {
    const e = err as { status?: number; code?: string; message?: string };
    if (e.status) res.status(e.status).json({ error: { code: e.code, message: e.message } });
    else next(err);
  }
});

// POST /auth/logout
router.post('/auth/logout', requireAuth, (_req: Request, res: Response) => {
  res.clearCookie('token').json({ ok: true });
});

// GET /auth/me
router.get('/auth/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.user!.userId).select('-passwordHash');
    if (!user) { res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } }); return; }
    res.json(user);
  } catch (err) { next(err); }
});

// PATCH /users/me
router.patch('/users/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, language } = req.body as { name?: string; language?: 'en' | 'bn' };
    const user = await updateProfile(req.user!.userId, { name, language });
    res.json(user);
  } catch (err) { next(err); }
});

export default router;

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { registerUser, loginUser, updateProfile } from '../services/authService';
import User from '../models/User';
import { parseOrThrow } from '../utils/validate';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
  role: z.enum(['traveller', 'operator']).default('traveller'),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  language: z.enum(['en', 'bn']).optional(),
});

function cookieOptions() {
  const isProd = process.env['NODE_ENV'] === 'production';
  return {
    httpOnly: true,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, email, password, role } = parseOrThrow(registerSchema, req.body);
    const user = await registerUser(name, email, password, role);
    res.status(201).json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      language: user.language,
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = parseOrThrow(loginSchema, req.body);
    const { user, token } = await loginUser(email, password);
    res.cookie('token', token, cookieOptions()).json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      language: user.language,
    });
  } catch (err) {
    next(err);
  }
}

export function logout(_req: Request, res: Response) {
  const { httpOnly, sameSite, secure } = cookieOptions();
  res.clearCookie('token', { httpOnly, sameSite, secure }).json({ ok: true });
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user!.userId).select('-passwordHash');
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } });
      return;
    }
    res.json(user);
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const patch = parseOrThrow(updateMeSchema, req.body);
    const user = await updateProfile(req.user!.userId, patch);
    res.json(user);
  } catch (err) {
    next(err);
  }
}

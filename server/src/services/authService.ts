import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import Operator from '../models/Operator';

const SALT_ROUNDS = 10;

export async function registerUser(name: string, email: string, password: string, role: 'traveller' | 'operator') {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) throw Object.assign(new Error('Email already in use'), { status: 409, code: 'EMAIL_TAKEN' });

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash, role });

  if (role === 'operator') {
    await Operator.create({ userId: user._id, companyName: name, verified: false });
  }

  return user;
}

export async function loginUser(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) throw Object.assign(new Error('Invalid credentials'), { status: 401, code: 'INVALID_CREDENTIALS' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw Object.assign(new Error('Invalid credentials'), { status: 401, code: 'INVALID_CREDENTIALS' });

  const secret = process.env['JWT_SECRET'] ?? 'dev_secret';
  const token = jwt.sign({ userId: user._id.toString(), role: user.role }, secret, { expiresIn: '7d' });
  return { user, token };
}

export async function updateProfile(userId: string, patch: { name?: string; language?: 'en' | 'bn' }) {
  const user = await User.findByIdAndUpdate(userId, patch, { returnDocument: 'after' }).select('-passwordHash');
  if (!user) throw Object.assign(new Error('User not found'), { status: 404, code: 'NOT_FOUND' });
  return user;
}

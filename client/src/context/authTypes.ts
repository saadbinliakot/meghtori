import { createContext } from 'react';
import type { UserDTO } from '../api/client';

export interface AuthContextValue {
  user: UserDTO | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserDTO>;
  register: (name: string, email: string, password: string, role: 'traveller' | 'operator') => Promise<UserDTO>;
  updateProfile: (patch: { name?: string; language?: 'en' | 'bn' }) => Promise<UserDTO>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

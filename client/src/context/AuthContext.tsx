import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type UserDTO } from '../api/client';
import { AuthContext } from './authTypes';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getMe()
      .then(u => {
        setUser(u);
        if (u.language === 'bn' || u.language === 'en') {
          i18n.changeLanguage(u.language);
          localStorage.setItem('meghtori_lang', u.language);
        }
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [i18n]);

  const login = async (email: string, password: string) => {
    const loggedIn = await api.login(email, password);
    setUser(loggedIn);
    return loggedIn;
  };

  const register = async (name: string, email: string, password: string, role: 'traveller' | 'operator') => {
    await api.register(name, email, password, role);
    return login(email, password);
  };

  const updateProfile = async (patch: { name?: string; language?: 'en' | 'bn' }) => {
    const updated = await api.updateMe(patch);
    setUser(updated);
    return updated;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

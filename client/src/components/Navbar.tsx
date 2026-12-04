import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PixelSprite } from './PixelSprite';
import { Button, Panel } from './PixelUI';
import { api, type UserDTO } from '../api/client';

export function Navbar() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api.getMe().then(setUser).catch(() => setUser(null));
  }, []);

  const toggleLang = () => {
    const next = i18n.language === 'bn' ? 'en' : 'bn';
    i18n.changeLanguage(next);
    localStorage.setItem('meghtori_lang', next);
  };

  const showModuleNotice = () => {
    setNotice(t('nav.comingSoon'));
    window.setTimeout(() => setNotice(''), 2500);
  };

  const initials = user?.name
    ? user.name.slice(0, 2).toUpperCase()
    : 'TR';

  return (
    <>
      <header className="border-b-4 border-edge bg-night/95 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 no-underline">
              <PixelSprite name="ferry" scale={2.5} />
              <span className="font-pixel text-sm tracking-wider text-sun" style={{ textShadow: '2px 2px 0 #FF4D8D' }}>
                {t('brand')}
              </span>
            </Link>

            <nav className="flex items-center gap-5 text-sm">
              <Link
                to="/"
                className={`no-underline hover:text-sun ${location.pathname === '/' ? 'text-sun' : 'text-ink'}`}
              >
                {t('nav.planTrip')}
              </Link>
              <button type="button" onClick={showModuleNotice} className="cursor-pointer bg-transparent text-muted hover:text-ink">
                {t('nav.bookings')}
              </button>
              <button type="button" onClick={showModuleNotice} className="cursor-pointer bg-transparent text-muted hover:text-ink">
                {t('nav.alerts')}
              </button>
              <button type="button" onClick={showModuleNotice} className="cursor-pointer bg-transparent text-muted hover:text-ink">
                {t('nav.help')}
              </button>
              {notice && (
                <span className="border-2 border-sun bg-panel px-2 py-0.5 text-xs text-sun">
                  {notice}
                </span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleLang}
              className="pixel-badge cursor-pointer bg-teal px-3 py-1.5 text-[11px] text-night"
            >
              বাংলা | EN
            </button>
            <button
              type="button"
              onClick={() => setShowAuth(true)}
              title={user ? `${user.name} (${user.role})` : t('nav.account')}
              className="pixel-badge cursor-pointer bg-pink px-2.5 py-1.5 text-[11px] text-night"
            >
              {initials}
            </button>
          </div>
        </div>
      </header>

      {showAuth && (
        <AuthModal
          user={user}
          onClose={() => setShowAuth(false)}
          onAuthChange={setUser}
        />
      )}
    </>
  );
}

interface AuthModalProps {
  user: UserDTO | null;
  onClose: () => void;
  onAuthChange: (u: UserDTO | null) => void;
}

function AuthModal({ user, onClose, onAuthChange }: AuthModalProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        await api.register(name, email, password);
      }
      const loggedIn = await api.login(email, password);
      onAuthChange(loggedIn);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    onAuthChange(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <Panel className="w-full max-w-md p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-pixel text-sm text-sun">{t('auth.title')}</h2>
          <button type="button" onClick={onClose} className="cursor-pointer text-sm text-muted hover:text-ink">
            [X]
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <p className="text-base text-ink">{user.name} ({user.email})</p>
            <Button variant="pink" onClick={handleLogout} className="w-full">
              {t('auth.logout')}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex gap-2">
              <Button
                type="button"
                variant={mode === 'login' ? 'teal' : 'panel'}
                onClick={() => setMode('login')}
                className="flex-1 py-2 text-[10px]"
              >
                {t('auth.login')}
              </Button>
              <Button
                type="button"
                variant={mode === 'register' ? 'teal' : 'panel'}
                onClick={() => setMode('register')}
                className="flex-1 py-2 text-[10px]"
              >
                {t('auth.register')}
              </Button>
            </div>

            {mode === 'register' && (
              <input
                type="text"
                required
                placeholder={t('auth.name')}
                value={name}
                onChange={e => setName(e.target.value)}
                className="pixel-panel-dark w-full px-3 py-2 text-sm text-ink outline-none"
              />
            )}
            <input
              type="email"
              required
              placeholder={t('auth.email')}
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="pixel-panel-dark w-full px-3 py-2 text-sm text-ink outline-none"
            />
            <input
              type="password"
              required
              placeholder={t('auth.password')}
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="pixel-panel-dark w-full px-3 py-2 text-sm text-ink outline-none"
            />
            {error && <p className="text-sm text-pink">{error}</p>}
            <Button type="submit" disabled={busy} variant="pink" className="w-full">
              {mode === 'login' ? t('auth.login') : t('auth.register')}
            </Button>
          </form>
        )}
      </Panel>
    </div>
  );
}

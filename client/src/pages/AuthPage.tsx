import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PixelSprite } from '../components/PixelSprite';
import { Badge, Button, Panel } from '../components/PixelUI';
import { useAuth } from '../context/useAuth';

export function AuthPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, login, register, updateProfile, logout } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'traveller' | 'operator'>('traveller');

  const [profileName, setProfileName] = useState(user?.name ?? '');
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        await register(name, email, password, role);
      } else {
        await login(email, password);
      }
      navigate('/plan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    setBusy(true);
    try {
      const lang = i18n.language === 'bn' ? 'bn' : 'en';
      await updateProfile({ name: profileName || user?.name, language: lang });
      setSavedNotice(t('auth.saved'));
      window.setTimeout(() => setSavedNotice(''), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-night px-4 py-12">
      <div className="mx-auto max-w-md">
        <Panel className="p-6 md:p-8">
          <div className="mb-5 flex items-center gap-3">
            <PixelSprite name="ferry" scale={3} />
            <div>
              <h1 className="font-pixel text-base text-sun">{t('auth.title')}</h1>
              <p className="mt-1 text-xs text-muted">{t('auth.subtitle')}</p>
            </div>
          </div>

          {user ? (
            <div className="space-y-4">
              <div className="pixel-panel-dark space-y-2 p-4">
                <p className="text-xs text-muted">{t('auth.loggedInAs')}</p>
                <p className="text-lg font-bold text-ink">{user.name}</p>
                <p className="text-sm text-muted">{user.email}</p>
                <Badge color={user.role === 'operator' ? 'sun' : 'teal'}>{user.role}</Badge>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3">
                <label className="block text-xs text-muted">{t('auth.name')}</label>
                <input
                  type="text"
                  value={profileName || user.name}
                  onChange={e => setProfileName(e.target.value)}
                  className="pixel-panel-dark w-full px-3 py-2.5 text-sm text-ink outline-none focus:border-teal"
                />
                {savedNotice && <p className="text-xs text-green">{savedNotice}</p>}
                {error && <p className="text-xs text-pink">{error}</p>}
                <Button type="submit" disabled={busy} variant="teal" className="w-full">
                  {t('auth.saveProfile')}
                </Button>
              </form>

              <Button type="button" variant="pink" onClick={logout} className="w-full">
                {t('auth.logout')}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={mode === 'login' ? 'teal' : 'panel'}
                  onClick={() => { setMode('login'); setError(''); }}
                  className="flex-1 py-2 text-[10px]"
                >
                  {t('auth.login')}
                </Button>
                <Button
                  type="button"
                  variant={mode === 'register' ? 'teal' : 'panel'}
                  onClick={() => { setMode('register'); setError(''); }}
                  className="flex-1 py-2 text-[10px]"
                >
                  {t('auth.register')}
                </Button>
              </div>

              {mode === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder={t('auth.name')}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="pixel-panel-dark w-full px-3 py-2.5 text-sm text-ink outline-none focus:border-teal"
                  />
                  <div>
                    <label className="mb-1 block text-xs text-muted">{t('auth.role')}</label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={role === 'traveller' ? 'sun' : 'panel'}
                        onClick={() => setRole('traveller')}
                        className="flex-1 py-2 text-[10px]"
                      >
                        {t('auth.traveller')}
                      </Button>
                      <Button
                        type="button"
                        variant={role === 'operator' ? 'sun' : 'panel'}
                        onClick={() => setRole('operator')}
                        className="flex-1 py-2 text-[10px]"
                      >
                        {t('auth.operator')}
                      </Button>
                    </div>
                  </div>
                </>
              )}

              <input
                type="email"
                required
                placeholder={t('auth.email')}
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="pixel-panel-dark w-full px-3 py-2.5 text-sm text-ink outline-none focus:border-teal"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder={t('auth.password')}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="pixel-panel-dark w-full px-3 py-2.5 text-sm text-ink outline-none focus:border-teal"
              />

              {error && (
                <p className="border-2 border-pink bg-night px-3 py-2 text-xs text-pink">{error}</p>
              )}

              <Button type="submit" disabled={busy} variant="pink" className="w-full">
                {mode === 'login' ? t('auth.login') : t('auth.register')}
              </Button>
            </form>
          )}
        </Panel>
      </div>
    </main>
  );
}

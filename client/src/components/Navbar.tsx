import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PixelSprite } from './PixelSprite';
import { useAuth } from '../context/useAuth';

export function Navbar() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const { user, updateProfile } = useAuth();

  const toggleLang = () => {
    const next: 'en' | 'bn' = i18n.language === 'bn' ? 'en' : 'bn';
    i18n.changeLanguage(next);
    localStorage.setItem('meghtori_lang', next);
    if (user) {
      updateProfile({ language: next }).catch(() => {});
    }
  };

  const badgeText = user
    ? user.name.slice(0, 2).toUpperCase()
    : t('nav.login');

  const navLinkClass = (path: string) =>
    `no-underline hover:text-sun ${location.pathname === path ? 'text-sun' : 'text-ink'}`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b-4 border-edge bg-night/95 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 no-underline">
              <PixelSprite name="ferry" scale={2.5} />
              <span
                className="font-pixel text-sm tracking-wider text-sun"
                style={{ textShadow: '2px 2px 0 #FF4D8D' }}
              >
                {t('brand')}
              </span>
            </Link>

            <nav className="flex flex-wrap items-center gap-5 text-sm">
              <Link to="/" className={navLinkClass('/')}>
                {t('nav.home')}
              </Link>
              <Link to="/plan" className={navLinkClass('/plan')}>
                {t('nav.planTrip')}
              </Link>
              <Link to="/map" className={navLinkClass('/map')}>
                {t('nav.stormMap')}
              </Link>
              <Link to="/team-modules" className={navLinkClass('/team-modules')}>
                {t('nav.bookings')}
              </Link>
              <Link to="/module3" className={navLinkClass('/module3')}>
                {t('nav.alerts')}
              </Link>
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
            <Link
              to="/auth"
              title={user ? `${user.name} (${user.role})` : t('nav.account')}
              className="pixel-badge bg-pink px-3 py-1.5 text-[11px] text-night no-underline"
            >
              {badgeText}
            </Link>
          </div>
        </div>
      </header>

    </>
  );
}

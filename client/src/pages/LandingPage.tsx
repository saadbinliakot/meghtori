import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PixelSprite } from '../components/PixelSprite';
import { Badge, Button, Panel } from '../components/PixelUI';

const LANDING_STARS = [
  { top: '10%', left: '10%', color: '#FFD93D', delay: '0s' },
  { top: '22%', left: '28%', color: '#F4F1FF', delay: '0.4s' },
  { top: '14%', left: '54%', color: '#A78BFA', delay: '0.9s' },
  { top: '28%', left: '72%', color: '#FFD93D', delay: '0.2s' },
  { top: '16%', left: '88%', color: '#F4F1FF', delay: '1.1s' },
  { top: '38%', left: '18%', color: '#F4F1FF', delay: '0.7s' },
];

export function LandingPage() {
  const { t } = useTranslation();

  return (
    <main className="min-h-[calc(100vh-64px)] bg-night px-4 py-10 md:py-14">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Left: Big Brand Typography & Subtitle */}
        <div className="space-y-6 lg:col-span-6">
          <Badge color="teal">{t('landing.eyebrow')}</Badge>

          <h1
            className="font-pixel text-3xl leading-tight text-sun sm:text-4xl md:text-5xl"
            style={{ textShadow: '4px 4px 0 #FF4D8D' }}
          >
            {t('landing.title')}
          </h1>

          <p className="max-w-xl text-lg leading-relaxed text-ink/90 md:text-xl">
            {t('landing.subtitle')}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Panel className="p-4">
              <p className="font-pixel text-[10px] leading-snug text-pink">
                {t('landing.feature1Title')}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {t('landing.feature1Desc')}
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="font-pixel text-[10px] leading-snug text-teal">
                {t('landing.feature2Title')}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {t('landing.feature2Desc')}
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="font-pixel text-[10px] leading-snug text-sun">
                {t('landing.feature3Title')}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {t('landing.feature3Desc')}
              </p>
            </Panel>
          </div>
        </div>

        {/* Right: Big Pixel Ship Design + Start Your Journey CTA at bottom */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <Panel className="relative h-80 overflow-hidden bg-night sm:h-96">
            {LANDING_STARS.map((s, idx) => (
              <span
                key={idx}
                className="anim-twinkle absolute h-1.5 w-1.5"
                style={{ top: s.top, left: s.left, backgroundColor: s.color, animationDelay: s.delay }}
              />
            ))}

            {/* Moon & Clouds */}
            <div className="absolute right-6 top-5 flex items-center">
              <PixelSprite name="moon" scale={6} className="-mr-8 -mt-3" />
              <PixelSprite name="cloud" scale={4} className="anim-drift opacity-85" />
            </div>
            <div className="anim-drift absolute left-8 top-10 opacity-40">
              <PixelSprite name="cloud" scale={4} />
            </div>

            {/* Stepped Wave Bar */}
            <div className="pixel-waves-bar absolute inset-x-0 bottom-0 h-20 border-t-4 border-[#6C2BD9]/60" />

            {/* Whale & Lighthouse */}
            <div className="anim-bob absolute bottom-12 left-6">
              <PixelSprite name="whale" scale={4.5} />
            </div>
            <div className="absolute bottom-14 right-6">
              <PixelSprite name="lighthouse" scale={5} />
            </div>

            {/* Big Hero Ship */}
            <div className="anim-bob absolute bottom-12 left-1/2 -translate-x-1/2">
              <PixelSprite name="ferry" scale={14} />
            </div>
          </Panel>

          <div className="flex flex-wrap gap-3">
            <Link to="/plan" className="flex-1 min-w-[220px]">
              <Button variant="pink" className="w-full py-4 text-xs">
                {t('landing.startJourney')} ➔
              </Button>
            </Link>
            <Link to="/map" className="min-w-[180px]">
              <Button variant="teal" className="w-full py-4 text-xs">
                {t('landing.openMap')}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

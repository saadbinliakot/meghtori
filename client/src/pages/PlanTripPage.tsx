import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, type PortDTO } from '../api/client';
import { PixelSprite } from '../components/PixelSprite';
import { Badge, Button, Panel } from '../components/PixelUI';
import { todayBdDate } from '../utils/mapHelpers';

const STARS = [
  { top: '12%', left: '8%', color: '#FFD93D', delay: '0s' },
  { top: '20%', left: '19%', color: '#F4F1FF', delay: '0.5s' },
  { top: '9%', left: '43%', color: '#F4F1FF', delay: '1.1s' },
  { top: '26%', left: '32%', color: '#A78BFA', delay: '0.3s' },
  { top: '14%', left: '66%', color: '#FFD93D', delay: '0.8s' },
  { top: '29%', left: '72%', color: '#F4F1FF', delay: '1.4s' },
  { top: '18%', left: '91%', color: '#FFD93D', delay: '0.2s' },
  { top: '34%', left: '14%', color: '#A78BFA', delay: '0.9s' },
  { top: '38%', left: '84%', color: '#F4F1FF', delay: '0.6s' },
];

interface PortInputProps {
  label: string;
  placeholder: string;
  value: string;
  ports: PortDTO[];
  portLabel: (p: PortDTO) => string;
  onChangeText: (text: string) => void;
  onSelectPort: (p: PortDTO) => void;
  onFocusSearch: () => void;
}

function PortInput({
  label,
  placeholder,
  value,
  ports,
  portLabel,
  onChangeText,
  onSelectPort,
  onFocusSearch,
}: PortInputProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <label className="mb-1.5 block text-xs text-muted">{label}</label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onFocus={() => { setOpen(true); onFocusSearch(); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={e => onChangeText(e.target.value)}
        className="pixel-panel-dark w-full px-3 py-3 text-sm text-ink outline-none focus:border-teal"
      />
      {open && ports.length > 0 && (
        <ul className="pixel-panel-dark absolute z-30 mt-1 max-h-48 w-full overflow-auto">
          {ports.map(p => (
            <li key={p._id}>
              <button
                type="button"
                onMouseDown={() => {
                  onSelectPort(p);
                  setOpen(false);
                }}
                className="w-full cursor-pointer px-3 py-2 text-left text-sm text-ink hover:bg-panel"
              >
                {portLabel(p)} <span className="text-xs text-muted">({p.code})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function getPortLabel(p: PortDTO, lang: string) {
  return lang === 'bn' ? p.nameBn : p.name;
}

function matchPortCode(text: string, list: PortDTO[]): string {
  const clean = text.trim().toLowerCase();
  if (!clean) return '';
  const hit = list.find(
    p => p.code.toLowerCase() === clean || p.name.toLowerCase() === clean || p.nameBn === text.trim()
  );
  return hit?.code ?? '';
}

export function PlanTripPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [fromPorts, setFromPorts] = useState<PortDTO[]>([]);
  const [toPorts, setToPorts] = useState<PortDTO[]>([]);
  const [fromCode, setFromCode] = useState('');
  const [toCode, setToCode] = useState('');
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');

  const [date, setDate] = useState(todayBdDate);
  const [passengers, setPassengers] = useState(2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const portLabel = (p: PortDTO) => getPortLabel(p, i18n.language);

  useEffect(() => {
    api.searchPorts('').then(list => {
      setFromPorts(list);
      if (fromCode) {
        const picked = list.find(p => p.code === fromCode);
        if (picked) setFromText(getPortLabel(picked, i18n.language));
      }
    }).catch(() => {});
  }, [i18n.language, fromCode]);

  useEffect(() => {
    api.searchPorts('', fromCode || undefined).then(list => {
      setToPorts(list);
      if (!toCode) return;
      const valid = list.find(p => p.code === toCode);
      if (valid) {
        setToText(getPortLabel(valid, i18n.language));
      } else {
        setToCode('');
        setToText('');
      }
    }).catch(() => {});
  }, [fromCode, toCode, i18n.language]);

  const queryFromPorts = async (q: string) => {
    try {
      setFromPorts(await api.searchPorts(q));
    } catch {
      // keep existing suggestions
    }
  };

  const queryToPorts = async (q: string) => {
    try {
      setToPorts(await api.searchPorts(q, fromCode || undefined));
    } catch {
      // keep existing suggestions
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const resolvedFrom = fromCode || matchPortCode(fromText, fromPorts);
    const resolvedTo = toCode || matchPortCode(toText, toPorts);

    if (!resolvedFrom || !resolvedTo) {
      setError(t('home.pickPorts'));
      return;
    }
    setLoading(true);
    try {
      const route = await api.findRoute(resolvedFrom, resolvedTo);
      const params = new URLSearchParams({
        routeId: route.routeId,
        from: resolvedFrom,
        to: resolvedTo,
        date,
        time: '08:00',
        passengers: String(passengers),
      });
      navigate(`/risk?${params.toString()}`);
    } catch {
      setError(t('home.noRoute'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-night pb-16">
      {/* Pixel Night Sea Scene */}
      <section className="relative h-80 overflow-hidden bg-night md:h-96">
        {STARS.map((s, idx) => (
          <span
            key={idx}
            className="anim-twinkle absolute h-1.5 w-1.5"
            style={{ top: s.top, left: s.left, backgroundColor: s.color, animationDelay: s.delay }}
          />
        ))}

        {/* Moon & Clouds */}
        <div className="absolute right-8 top-4 flex items-center md:right-20">
          <PixelSprite name="moon" scale={8} className="-mr-12 -mt-4" />
          <PixelSprite name="cloud" scale={5} className="anim-drift opacity-80" />
        </div>
        <div className="anim-drift absolute left-10 top-6 opacity-35">
          <PixelSprite name="cloud" scale={5} />
        </div>

        {/* Lighthouse beam anchored right onto the lighthouse lantern */}
        <div
          className="pointer-events-none absolute bottom-20 right-24 hidden h-24 w-72 opacity-15 md:block"
          style={{
            background: '#F4F1FF',
            clipPath: 'polygon(100% 35%, 100% 50%, 0% 100%, 0% 0%)',
          }}
        />

        {/* Sea horizon & stepped waves */}
        <div className="pixel-waves-bar absolute inset-x-0 bottom-0 h-20 border-t-4 border-[#6C2BD9]/60" />

        <div className="anim-bob absolute bottom-14 left-8 md:left-24">
          <PixelSprite name="whale" scale={6} />
        </div>
        <div className="anim-bob absolute bottom-14 left-1/2 -translate-x-1/2">
          <PixelSprite name="ferry" scale={10} />
        </div>
        <div className="absolute bottom-14 right-8 md:right-20">
          <PixelSprite name="lighthouse" scale={6} />
        </div>
      </section>

      {/* Overlapping Search Panel */}
      <section className="relative z-10 mx-auto -mt-10 max-w-5xl px-4">
        <Panel className="p-6 md:p-8">
          <h1 className="pixel-title text-lg leading-relaxed text-ink md:text-2xl">
            {t('home.title')}
          </h1>
          <p className="mt-2 text-sm text-muted md:text-base">{t('home.subtitle')}</p>

          <form
            onSubmit={handleSubmit}
            className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[1.4fr_1.4fr_1fr_0.7fr_auto] md:items-end"
          >
            <PortInput
              label={t('home.from')}
              placeholder={t('home.selectPort')}
              value={fromText}
              ports={fromPorts}
              portLabel={portLabel}
              onFocusSearch={() => queryFromPorts('')}
              onChangeText={text => { setFromText(text); setFromCode(''); queryFromPorts(text); }}
              onSelectPort={p => { setFromCode(p.code); setFromText(portLabel(p)); }}
            />

            <PortInput
              label={t('home.to')}
              placeholder={t('home.selectPort')}
              value={toText}
              ports={toPorts}
              portLabel={portLabel}
              onFocusSearch={() => queryToPorts('')}
              onChangeText={text => { setToText(text); setToCode(''); queryToPorts(text); }}
              onSelectPort={p => { setToCode(p.code); setToText(portLabel(p)); }}
            />

            <div>
              <label className="mb-1.5 block text-xs text-muted">{t('home.date')}</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="pixel-panel-dark w-full px-3 py-3 text-sm text-ink outline-none focus:border-teal"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-muted">{t('home.passengers')}</label>
              <input
                type="number"
                min={1}
                max={20}
                value={passengers}
                onChange={e => setPassengers(Number(e.target.value))}
                className="pixel-panel-dark w-full px-3 py-3 text-sm text-ink outline-none focus:border-teal"
              />
            </div>

            <div>
              <Button type="submit" disabled={loading} variant="pink" className="w-full whitespace-nowrap px-5 py-3.5">
                {loading ? t('home.checking') : t('home.checkRisk')}
              </Button>
            </div>
          </form>

          {error && (
            <p className="mt-4 border-2 border-pink bg-night px-3 py-2 text-sm text-pink">
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Badge color="teal">{t('home.badgeFree')}</Badge>
            <Badge color="sun">{t('home.badgeGuarantee')}</Badge>
            <Badge color="lav">{t('home.badgeVerified')}</Badge>
          </div>
        </Panel>
      </section>
    </main>
  );
}

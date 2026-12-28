import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  api,
  type AdviceDTO,
  type RiskDeparturesDTO,
  type RiskLevel,
  type RiskOutlookDTO,
  type RiskScoreDTO,
  type RouteDTO,
} from '../api/client';
import { PixelSprite } from '../components/PixelSprite';
import { Badge, Button, Panel } from '../components/PixelUI';
import { RouteMap } from '../components/RouteMap';
import { todayBdDate } from '../utils/mapHelpers';

function riskTextColor(level: RiskLevel): string {
  if (level === 'low') return 'text-green';
  if (level === 'moderate') return 'text-sun';
  return 'text-pink';
}

function riskBgColor(level: RiskLevel): string {
  if (level === 'low') return 'bg-green';
  if (level === 'moderate') return 'bg-sun';
  return 'bg-pink';
}

function badgeColor(level: RiskLevel): 'green' | 'sun' | 'pink' {
  if (level === 'low') return 'green';
  if (level === 'moderate') return 'sun';
  return 'pink';
}

function formatDayShort(dateStr: string, lang: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'short' });
}

export function RiskResultPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const routeId = searchParams.get('routeId') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const date = searchParams.get('date') ?? todayBdDate();
  const time = searchParams.get('time') ?? '08:00';
  const hasRoute = Boolean(routeId && from && to);

  const [route, setRoute] = useState<RouteDTO | null>(null);
  const [risk, setRisk] = useState<RiskScoreDTO | null>(null);
  const [departures, setDepartures] = useState<RiskDeparturesDTO | null>(null);
  const [outlook, setOutlook] = useState<RiskOutlookDTO | null>(null);
  const [advice, setAdvice] = useState<AdviceDTO | null>(null);

  const requestKey = `${routeId}|${from}|${to}|${date}|${time}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [moduleNotice, setModuleNotice] = useState('');
  const loading = hasRoute && loadedKey !== requestKey;

  useEffect(() => {
    if (!hasRoute) return;
    let active = true;

    Promise.all([
      api.findRoute(from, to),
      api.getRiskScore(routeId, date, time),
      api.getRiskDepartures(routeId, date),
      api.getRiskOutlook(routeId, 7),
    ])
      .then(([routeRes, scoreRes, depRes, outRes]) => {
        if (!active) return;
        setRoute(routeRes);
        setRisk(scoreRes);
        setDepartures(depRes);
        setOutlook(outRes);
        setError('');
        setLoadedKey(requestKey);
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t('risk.loadError'));
        setLoadedKey(requestKey);
      });

    return () => { active = false; };
  }, [hasRoute, requestKey, routeId, from, to, date, time, t]);

  useEffect(() => {
    if (!hasRoute) return;
    const lang = i18n.language === 'bn' ? 'bn' : 'en';
    api.getAdvice(routeId, date, time, lang).then(setAdvice).catch(() => {});
  }, [hasRoute, routeId, date, time, i18n.language]);

  const selectSlot = (newDate: string, newTime: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('date', newDate);
    next.set('time', newTime);
    setSearchParams(next);
  };

  const triggerModule2Notice = () => {
    setModuleNotice(t('nav.comingSoon'));
    window.setTimeout(() => setModuleNotice(''), 2500);
  };

  const fromName = route
    ? (i18n.language === 'bn' ? route.fromPort.nameBn : route.fromPort.name)
    : from;
  const toName = route
    ? (i18n.language === 'bn' ? route.toPort.nameBn : route.toPort.name)
    : to;

  if (!hasRoute) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <Panel className="space-y-4 p-8 text-center">
          <h1 className="pixel-title text-sm text-sun">{t('risk.noRouteTitle')}</h1>
          <p className="text-sm text-muted">{t('risk.noRouteHint')}</p>
          <Link to="/plan" className="inline-block">
            <Button variant="pink">{t('risk.pickRouteBtn')}</Button>
          </Link>
        </Panel>
      </main>
    );
  }

  if (loading && !risk) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        <Panel className="p-8 text-center">
          <p className="font-pixel text-sm text-teal">{t('risk.loading')}</p>
        </Panel>
      </main>
    );
  }

  if (error || !risk) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        <Panel className="space-y-4 p-8">
          <p className="text-base text-pink">{error || t('risk.loadError')}</p>
          <Link to="/plan" className="inline-block">
            <Button variant="teal">{t('risk.backHome')}</Button>
          </Link>
        </Panel>
      </main>
    );
  }

  const totalBlocks = 15;
  const filledBlocks = Math.max(1, Math.round((risk.score / 100) * totalBlocks));

  return (
    <main className="min-h-[calc(100vh-64px)] bg-night px-4 py-8">
      <div className="mx-auto max-w-7xl">
        {/* Route Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="pixel-title text-lg uppercase text-ink md:text-2xl">
              {fromName} ➔ {toName}
            </h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge color="sky">{date}</Badge>
              <Badge color="lav">{time}</Badge>
              {route && (
                <Badge color="teal">
                  {t('risk.distance', { km: route.distanceKm, min: route.usualDurationMin })}
                </Badge>
              )}
            </div>
          </div>
          <Link to="/plan">
            <Button variant="panel" className="text-[10px]">
              {t('risk.backHome')}
            </Button>
          </Link>
        </div>

        {risk.providerStatus === 'degraded' && (
          <div className="mb-6 border-2 border-sun bg-panel px-4 py-3 text-sm text-sun" role="alert">
            {t('risk.degradedWarning')}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column */}
          <div className="space-y-6 lg:col-span-8">
            {/* Risk Score Meter */}
            <Panel className="p-6">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-xs uppercase text-muted">{t('risk.scoreTitle')}</p>
                  <p className={`font-pixel mt-1 text-4xl md:text-5xl ${riskTextColor(risk.level)}`}>
                    {risk.score}
                  </p>
                </div>

                <div className="flex-1 min-w-[220px]">
                  <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1">
                    {Array.from({ length: totalBlocks }).map((_, idx) => {
                      const active = idx < filledBlocks;
                      let colorClass = 'bg-night border-edge/40';
                      if (active) {
                        if (idx < 7) colorClass = 'bg-green border-night';
                        else if (idx < 11) colorClass = 'bg-sun border-night';
                        else colorClass = 'bg-pink border-night';
                      }
                      return (
                        <div
                          key={idx}
                          className={`h-10 border-2 ${colorClass}`}
                        />
                      );
                    })}
                  </div>
                  <p className={`font-pixel mt-3 text-xs ${riskTextColor(risk.level)}`}>
                    {t(`risk.levels.${risk.level}`)}
                  </p>
                </div>
              </div>
            </Panel>

            {/* Wave / Wind / Rain Stat Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Panel className="p-4">
                <p className="text-sm text-muted">{t('risk.waves')}</p>
                <p className="font-pixel mt-2 text-lg text-pink">
                  {risk.reasons.waveHeightM} {t('risk.unitMeter')}
                </p>
              </Panel>
              <Panel className="p-4">
                <p className="text-sm text-muted">{t('risk.wind')}</p>
                <p className="font-pixel mt-2 text-lg text-sun">
                  {risk.reasons.windKmh} {t('risk.unitKmh')}
                </p>
              </Panel>
              <Panel className="p-4">
                <p className="text-sm text-muted">{t('risk.rain')}</p>
                <p className="font-pixel mt-2 text-lg text-sky">
                  {risk.reasons.rainPct}%
                </p>
              </Panel>
            </div>

            {/* Next 7 Days Block Chart */}
            {outlook && (
              <Panel className="p-6">
                <h2 className="font-pixel mb-6 text-xs uppercase text-ink">
                  {t('risk.next7Days')}
                </h2>
                <div className="grid grid-cols-7 items-end gap-3 pt-4">
                  {outlook.outlook.map(day => {
                    const blocks = Math.max(1, Math.min(8, Math.ceil((day.score / 100) * 8)));
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => selectSlot(day.date, time)}
                        title={`${day.date}: ${day.score}/100`}
                        className="flex cursor-pointer flex-col items-center gap-2 bg-transparent p-1 hover:bg-night/50"
                      >
                        <div className="flex h-36 flex-col-reverse gap-1">
                          {Array.from({ length: blocks }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`block h-3 w-full max-w-7 border border-night ${riskBgColor(day.level)}`}
                            />
                          ))}
                        </div>
                        <span className="text-xs text-muted">
                          {formatDayShort(day.date, i18n.language)}
                        </span>
                        <span className={`text-xs font-bold ${riskTextColor(day.level)}`}>
                          {day.score}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Panel>
            )}

            {/* Small Pixel Leaflet Map */}
            {route && (
              <Panel className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-pixel text-xs uppercase text-ink">{t('risk.routeMap')}</h2>
                  <span className="text-xs text-muted">{t('risk.satelliteNote')}</span>
                </div>
                <RouteMap route={route} date={date} time={time} lang={i18n.language} />
              </Panel>
            )}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-4 lg:col-span-4">
            {/* Turtle Advice Card */}
            {advice && (
              <div
                className={`border-4 border-night p-5 text-night shadow-[4px_4px_0_0_#050816] ${
                  advice.decision === 'go' ? 'bg-green' : 'bg-sun'
                }`}
              >
                <div className="flex items-center gap-3">
                  <PixelSprite name="turtle" scale={4} />
                  <h2 className="font-pixel text-sm uppercase">
                    {t(`risk.decisions.${advice.decision}`)}
                  </h2>
                </div>
                <p className="mt-3 text-base font-medium leading-snug">{advice.message}</p>
                {advice.betterSlot && (
                  <button
                    type="button"
                    onClick={() => selectSlot(advice.betterSlot!.date, advice.betterSlot!.time)}
                    className="mt-3 cursor-pointer border-2 border-night bg-ink px-2.5 py-1 text-xs font-bold text-night"
                  >
                    {advice.betterSlot.date} · {advice.betterSlot.time} ({advice.betterSlot.score})
                  </button>
                )}
              </div>
            )}

            <Button variant="pink" onClick={triggerModule2Notice} className="w-full">
              {t('risk.bookGuarantee')}
            </Button>
            <Link
              to={`/map?routeId=${encodeURIComponent(routeId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}`}
              className="block"
            >
              <Button variant="teal" className="w-full">
                {t('risk.openStormMap')}
              </Button>
            </Link>

            {moduleNotice && (
              <p className="border-2 border-sun bg-panel px-3 py-2 text-center text-xs text-sun">
                {moduleNotice}
              </p>
            )}

            {/* Today's Departures */}
            {departures && (
              <Panel className="p-5">
                <h2 className="font-pixel mb-4 text-xs uppercase text-ink">
                  {t('risk.todaysDepartures')}
                </h2>
                <div className="space-y-2.5">
                  {departures.departures.map(slot => {
                    const selected = slot.time === time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        onClick={() => selectSlot(date, slot.time)}
                        className={`flex w-full cursor-pointer items-center justify-between border-2 px-3 py-2 text-left ${
                          selected ? 'border-teal bg-night' : 'border-transparent bg-night/40 hover:border-edge'
                        }`}
                      >
                        <span className="text-base text-ink">{slot.time}</span>
                        <Badge color={badgeColor(slot.level)}>
                          {t(`risk.shortLevels.${slot.level}`)} {slot.score}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </Panel>
            )}

            <p className="text-center text-xs text-muted">{t('risk.disclaimer')}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Panel } from '../components/PixelUI';
import { api, type SavedTripDTO } from '../api/client';
import { useAuth } from '../context/useAuth';

const OFFLINE_TRIPS = 'meghtori_saved_trips';
const SOS_QUEUE = 'meghtori_sos_queue';

function readJson<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; }
}

export function Module3Page() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const lang = i18n.language === 'bn' ? 'bn' : 'en';
  const [trips, setTrips] = useState<SavedTripDTO[]>(() => readJson<SavedTripDTO[]>(OFFLINE_TRIPS, []));
  const [webPush, setWebPush] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [emergencyContacts, setEmergencyContacts] = useState(() => readJson<string[]>('meghtori_emergency_contacts', []));
  const [contactText, setContactText] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    api.getModule3Preferences().then(p => {
      setWebPush(p.webPush);
      setTelegram(p.telegram);
      setTelegramChatId(p.telegramChatId);
    }).catch(() => {});
    api.getModule3Trips().then(serverTrips => {
      setTrips(serverTrips);
      localStorage.setItem(OFFLINE_TRIPS, JSON.stringify(serverTrips));
    }).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!webPush || !trips.length) return;
    const checkRiskChanges = async () => {
      for (const trip of trips) {
        const previousScore = typeof trip.latestForecast?.score === 'number' ? trip.latestForecast.score : null;
        try {
          const current = await api.getRiskScore(trip.routeId, trip.date, trip.time);
          if (previousScore !== null && previousScore !== current.score && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(lang === 'bn' ? 'মেঘতরীর ঝুঁকি পরিবর্তিত হয়েছে' : 'Meghtori risk changed', {
              body: lang === 'bn' ? `${trip.fromCode} → ${trip.toCode}: ${previousScore} থেকে ${current.score}` : `${trip.fromCode} → ${trip.toCode}: ${previousScore} to ${current.score}`,
            });
          }
          const updated = { ...trip, latestForecast: { ...trip.latestForecast, score: current.score, level: current.level, savedAt: new Date().toISOString() } };
          trip.latestForecast = updated.latestForecast;
        } catch { /* Keep the last saved forecast when offline or provider unavailable. */ }
      }
      localStorage.setItem(OFFLINE_TRIPS, JSON.stringify(trips));
    };
    void checkRiskChanges();
    const interval = window.setInterval(checkRiskChanges, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [webPush, trips, lang]);

  useEffect(() => {
    if (!navigator.onLine) return;
    const queue = readJson<Array<Record<string, unknown>>>(SOS_QUEUE, []);
    if (!queue.length || !user) return;
    Promise.all(queue.map(item => api.sendSos(item as unknown as { lat: number; lon: number; accuracyM: number; emergencyContacts: string[] }))).then(() => {
      localStorage.removeItem(SOS_QUEUE);
    }).catch(() => {});
  }, [user]);

  const saveAlertPreferences = async () => {
    if (webPush && 'Notification' in window && Notification.permission !== 'granted') {
      await Notification.requestPermission();
    }
    if (user) {
      try {
        await api.updateModule3Preferences({ webPush, telegram, telegramChatId, language: lang });
      } catch {
        setMessage(t('module3.loginRequired'));
        return;
      }
    }
    setMessage(t('module3.saved'));
  };

  const saveCurrentTrip = async () => {
    const params = new URLSearchParams(window.location.search);
    const routeId = params.get('routeId');
    const fromCode = params.get('from');
    const toCode = params.get('to');
    const date = params.get('date');
    const time = params.get('time');
    if (!routeId || !fromCode || !toCode || !date || !time) {
      setMessage(t('module3.noCurrentTrip'));
      return;
    }

    let latestForecast: Record<string, unknown> = { savedAt: new Date().toISOString() };
    try {
      const [risk, advice] = await Promise.all([
        api.getRiskScore(routeId, date, time),
        api.getAdvice(routeId, date, time, lang),
      ]);
      latestForecast = { ...latestForecast, score: risk.score, level: risk.level, reasons: risk.reasons, advice };
    } catch { /* Save trip details even when live forecast data is temporarily unavailable. */ }

    const saved: SavedTripDTO = { routeId, fromCode, toCode, date, time, latestForecast };
    const next = [saved, ...trips.filter(item => !(item.routeId === routeId && item.date === date && item.time === time))].slice(0, 30);
    setTrips(next);
    localStorage.setItem(OFFLINE_TRIPS, JSON.stringify(next));
    if (navigator.onLine && user) {
      await api.saveModule3Trip(saved).catch(() => setMessage(t('module3.savedOffline')));
    }
    setMessage(t('module3.savedOffline'));
  };

  const addEmergencyContact = () => {
    const value = contactText.trim();
    if (!value) return;
    const next = [...emergencyContacts.filter(item => item !== value), value].slice(0, 10);
    setEmergencyContacts(next);
    localStorage.setItem('meghtori_emergency_contacts', JSON.stringify(next));
    setContactText('');
  };

  const pressSos = () => {
    if (!navigator.geolocation) {
      setMessage(t('module3.locationUnavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(position => {
      const event = {
        lat: position.coords.latitude,
        lon: position.coords.longitude,
        accuracyM: position.coords.accuracy,
        emergencyContacts,
      };
      if (navigator.onLine && user) {
        api.sendSos(event).then(() => setMessage(t('module3.sosSent'))).catch(() => {
          const queue = readJson<Array<typeof event>>(SOS_QUEUE, []);
          queue.push(event);
          localStorage.setItem(SOS_QUEUE, JSON.stringify(queue));
          setMessage(t('module3.sosQueued'));
        });
      } else {
        const queue = readJson<Array<typeof event>>(SOS_QUEUE, []);
        queue.push(event);
        localStorage.setItem(SOS_QUEUE, JSON.stringify(queue));
        setMessage(t('module3.sosQueued'));
      }
    }, () => setMessage(t('module3.locationUnavailable')), { enableHighAccuracy: true, timeout: 10000 });
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-night px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <Panel className="p-6">
          <h1 className="pixel-title text-lg text-sun">{t('module3.title')}</h1>
          <p className="mt-3 text-sm text-muted">{t('module3.subtitle')}</p>
        </Panel>

        <div className="grid gap-6 md:grid-cols-2">
          <Panel className="space-y-4 p-6">
            <h2 className="pixel-title text-xs text-teal">{t('module3.alertsTitle')}</h2>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={webPush} onChange={e => setWebPush(e.target.checked)} /> {t('module3.webPush')}</label>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={telegram} onChange={e => setTelegram(e.target.checked)} /> {t('module3.telegram')}</label>
            {telegram && <input className="w-full border-2 border-edge bg-night p-3 text-sm" value={telegramChatId} onChange={e => setTelegramChatId(e.target.value)} placeholder={t('module3.telegramChatId')} />}
            <Button variant="teal" onClick={saveAlertPreferences}>{t('module3.savePreferences')}</Button>
          </Panel>

          <Panel className="space-y-4 p-6">
            <h2 className="pixel-title text-xs text-teal">{t('module3.offlineTitle')}</h2>
            <Button variant="panel" onClick={saveCurrentTrip}>{t('module3.saveTrip')}</Button>
            <div className="space-y-2">
              {trips.map(trip => <div key={`${trip.routeId}-${trip.date}-${trip.time}`} className="border-2 border-edge p-3 text-sm"><b>{trip.fromCode} → {trip.toCode}</b><div>{trip.date} · {trip.time}</div></div>)}
              {!trips.length && <p className="text-sm text-muted">{t('module3.noSavedTrips')}</p>}
            </div>
          </Panel>
        </div>

        <Panel className="space-y-4 p-6">
          <h2 className="pixel-title text-xs text-pink">{t('module3.sosTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <input className="min-w-[220px] flex-1 border-2 border-edge bg-night p-3 text-sm" value={contactText} onChange={e => setContactText(e.target.value)} placeholder={t('module3.contactPlaceholder')} />
            <Button variant="panel" onClick={addEmergencyContact}>{t('module3.addContact')}</Button>
          </div>
          {emergencyContacts.map(contact => <p key={contact} className="text-sm text-muted">• {contact}</p>)}
          <Button variant="pink" onClick={pressSos}>{t('module3.pressSos')}</Button>
          <p className="text-xs text-muted">{t('module3.sosDisclaimer')}</p>
        </Panel>

        {message && <div role="status" className="border-4 border-sun bg-panel p-4 text-sm text-sun">{message}</div>}
      </div>
    </main>
  );
}

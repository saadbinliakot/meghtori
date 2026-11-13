import axios from 'axios';
import RiskCache from '../models/RiskCache';
import Route from '../models/Route';
import Port from '../models/Port';
import '../models/Vessel'; // register Vessel model for Trip.populate('vesselId')
import '../models/Operator'; // register Operator model for Trip.populate('operatorId')

// Cache TTL: 1 hour
const CACHE_TTL_MS = 60 * 60 * 1000;

function riskLevel(score: number): 'low' | 'moderate' | 'high' | 'extreme' {
  if (score < 30) return 'low';
  if (score < 55) return 'moderate';
  if (score < 80) return 'high';
  return 'extreme';
}

function computeScore(waveM: number, windKmh: number, rainPct: number): number {
  // Weighted formula: waves 50%, wind 30%, rain 20%
  const waveScore = Math.min((waveM / 4) * 100, 100);
  const windScore = Math.min((windKmh / 60) * 100, 100);
  const rainScore = Math.min(rainPct, 100);
  return Math.round(waveScore * 0.5 + windScore * 0.3 + rainScore * 0.2);
}

async function getRouteCoords(routeId: string) {
  const route = await Route.findOne({ routeId }).populate<{ fromPort: { lat: number; lon: number } }>('fromPort', 'lat lon');
  if (!route) throw Object.assign(new Error('Route not found'), { status: 404, code: 'ROUTE_NOT_FOUND' });
  const fp = route.fromPort as unknown as { lat: number; lon: number };
  return { lat: fp.lat, lon: fp.lon };
}

export async function getRiskScore(routeId: string, date: string, time: string) {
  // Check cache
  const cached = await RiskCache.findOne({ routeId, date, time });
  if (cached) return cached.data;

  const { lat, lon } = await getRouteCoords(routeId);

  // Open-Meteo Marine API
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wind_speed_10m&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const { data } = await axios.get(url);

  const hours: string[] = data.hourly?.time ?? [];
  const waveHeights: number[] = data.hourly?.wave_height ?? [];
  const winds: number[] = data.hourly?.wind_speed_10m ?? [];

  const targetHour = `${date}T${time}`;
  const idx = hours.findIndex((h: string) => h.startsWith(targetHour.slice(0, 13)));

  const waveM = idx >= 0 ? (waveHeights[idx] ?? 0) : 0;
  const windKmh = idx >= 0 ? ((winds[idx] ?? 0) * 3.6) : 0;

  // Rain % from forecast
  const fUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const { data: fData } = await axios.get(fUrl);
  const rainPcts: number[] = fData.hourly?.precipitation_probability ?? [];
  const rainPct = idx >= 0 ? (rainPcts[idx] ?? 0) : 0;

  const score = computeScore(waveM, windKmh, rainPct);
  const result = {
    routeId, date, time, score,
    level: riskLevel(score),
    reasons: { waveHeightM: Math.round(waveM * 10) / 10, windKmh: Math.round(windKmh), rainPct },
    source: 'open-meteo',
    fetchedAt: new Date().toISOString(),
  };

  await RiskCache.findOneAndUpdate(
    { routeId, date, time },
    { data: result, expiresAt: new Date(Date.now() + CACHE_TTL_MS) },
    { upsert: true }
  );

  return result;
}

export async function getRiskDepartures(routeId: string, date: string) {
  const cached = await RiskCache.findOne({ routeId, date, time: 'departures' });
  if (cached) return cached.data;

  // Build results for typical departure slots
  const slots = ['06:00', '07:00', '08:00', '09:00', '10:00', '14:00', '15:00'];
  const results = await Promise.all(slots.map(t => getRiskScore(routeId, date, t)));

  const result = { routeId, date, departures: results };
  await RiskCache.findOneAndUpdate(
    { routeId, date, time: 'departures' },
    { data: result, expiresAt: new Date(Date.now() + CACHE_TTL_MS) },
    { upsert: true }
  );
  return result;
}

export async function getRiskOutlook(routeId: string, days: number = 7) {
  const results = [];
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const date = d.toISOString().slice(0, 10);
    const score = await getRiskScore(routeId, date, '08:00');
    results.push({ date, score: (score as { score: number }).score, level: (score as { level: string }).level });
  }
  return { routeId, days, outlook: results };
}

export async function getMarineGrid(bbox: string, time: string) {
  // bbox = "minLat,minLon,maxLat,maxLon"
  const [minLat, minLon, maxLat, maxLon] = bbox.split(',').map(Number);
  const lat = ((minLat + maxLat) / 2).toFixed(4);
  const lon = ((minLon + maxLon) / 2).toFixed(4);
  const date = time ? time.slice(0, 10) : new Date().toISOString().slice(0, 10);

  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wind_speed_10m,swell_wave_height&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const { data } = await axios.get(url);

  return {
    bbox, time,
    grid: {
      wave: data.hourly?.wave_height ?? [],
      wind: data.hourly?.wind_speed_10m ?? [],
      swell: data.hourly?.swell_wave_height ?? [],
      times: data.hourly?.time ?? [],
    }
  };
}

export async function getStormCells(bbox: string) {
  // Simplified: return synthetic storm cell data based on forecast
  const [minLat, minLon, maxLat, maxLon] = bbox.split(',').map(Number);
  const lat = ((minLat + maxLat) / 2).toFixed(4);
  const lon = ((minLon + maxLon) / 2).toFixed(4);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation,precipitation_probability&timezone=Asia%2FDhaka&forecast_days=1`;
  const { data } = await axios.get(url);
  const precip: number[] = data.hourly?.precipitation ?? [];
  const maxPrecip = Math.max(...precip);

  const cells = maxPrecip > 5 ? [
    {
      id: 'cell_1',
      center: { lat: parseFloat(lat) + 0.05, lon: parseFloat(lon) - 0.03 },
      radiusKm: Math.round(maxPrecip * 2),
      note: maxPrecip > 20 ? 'Heavy rain band near the route' : 'Light rain band near the route',
    }
  ] : [];

  return { bbox, cells, fetchedAt: new Date().toISOString() };
}

export async function getVessels(routeId: string, date: string) {
  const Route_ = (await import('../models/Route')).default;
  const Trip = (await import('../models/Trip')).default;

  const route = await Route_.findOne({ routeId });
  if (!route) return { routeId, date, vessels: [] };

  const start = new Date(`${date}T00:00:00+06:00`);
  const end = new Date(`${date}T23:59:59+06:00`);

  const trips = await Trip.find({
    routeId: route._id,
    departureTime: { $gte: start, $lte: end },
  }).populate('vesselId', 'name type').populate('operatorId', 'companyName');

  return {
    routeId, date,
    vessels: trips.map(t => ({
      tripId: t._id,
      vessel: t.vesselId,
      departureTime: t.departureTime,
      arrivalTime: t.arrivalTime,
    })),
  };
}

import axios from 'axios';
import RiskCache from '../models/RiskCache';
import Route from '../models/Route';
import Trip from '../models/Trip';
import Port from '../models/Port';
import '../models/Vessel'; // register Vessel model for Trip.populate('vesselId')
import '../models/Operator'; // register Operator model for Trip.populate('operatorId')

// Cache TTL: 1 hour
const CACHE_TTL_MS = 60 * 60 * 1000;

interface HourlyWeatherData {
  marineHours: string[];
  waveHeights: number[];
  forecastHours: string[];
  windsKmh: number[];
  rainPcts: number[];
  providerStatus?: 'live' | 'degraded';
}

const hourlyWeatherRequests = new Map<string, Promise<HourlyWeatherData>>();

async function getWithRetry(url: string, attempts = 3) {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await axios.get(url);
    } catch (error) {
      lastError = error;
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status !== 429) throw error;
      if (attempt < attempts - 1) {
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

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

function getHourlyWeather(routeId: string, startDate: string, endDate = startDate): Promise<HourlyWeatherData> {
  const cacheDate = startDate === endDate ? startDate : `${startDate}_${endDate}`;
  const key = `${routeId}:${cacheDate}`;
  const pending = hourlyWeatherRequests.get(key);
  if (pending) return pending;

  const request = (async () => {
    const cached = await RiskCache.findOne({ routeId, date: cacheDate, time: 'hourly-weather' });
    if (cached) return cached.data as unknown as HourlyWeatherData;

    const { lat, lon } = await getRouteCoords(routeId);
    const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height&timezone=Asia%2FDhaka&start_date=${startDate}&end_date=${endDate}`;
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m,precipitation_probability&timezone=Asia%2FDhaka&start_date=${startDate}&end_date=${endDate}`;

    let marineData: { hourly?: { time?: string[]; wave_height?: number[] } };
    let forecastData: { hourly?: { time?: string[]; wind_speed_10m?: number[]; precipitation_probability?: number[] } };
    try {
      [ { data: marineData }, { data: forecastData } ] = await Promise.all([
        getWithRetry(marineUrl),
        getWithRetry(forecastUrl),
      ]);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 429) {
        const stale = await RiskCache.findOne({ routeId, date: cacheDate, time: 'hourly-weather' }).sort({ expiresAt: -1 });
        if (stale) return stale.data as unknown as HourlyWeatherData;

        const fallback: HourlyWeatherData = {
          marineHours: [], forecastHours: [], waveHeights: [], windsKmh: [], rainPcts: [], providerStatus: 'degraded'
        };
        const start = new Date(`${startDate}T00:00:00Z`);
        const end = new Date(`${endDate}T00:00:00Z`);
        const dayCount = Math.floor((end.getTime() - start.getTime()) / 86_400_000);
        for (let day = 0; day <= dayCount; day++) {
          const date = new Date(`${startDate}T00:00:00Z`);
          date.setUTCDate(date.getUTCDate() + day);
          const dateText = date.toISOString().slice(0, 10);
          for (let hour = 0; hour < 24; hour++) {
            const time = `${dateText}T${String(hour).padStart(2, '0')}`;
            fallback.marineHours.push(time);
            fallback.forecastHours.push(time);
            fallback.waveHeights.push(1.2);
            fallback.windsKmh.push(18);
            fallback.rainPcts.push(30);
          }
        }
        await RiskCache.findOneAndUpdate(
          { routeId, date: cacheDate, time: 'hourly-weather' },
          { data: fallback, expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
          { upsert: true }
        );
        return fallback;
      }
      throw error;
    }
    const weather: HourlyWeatherData = {
      marineHours: marineData.hourly?.time ?? [],
      waveHeights: marineData.hourly?.wave_height ?? [],
      forecastHours: forecastData.hourly?.time ?? [],
      windsKmh: forecastData.hourly?.wind_speed_10m ?? [],
      rainPcts: forecastData.hourly?.precipitation_probability ?? [],
    };

    await RiskCache.findOneAndUpdate(
      { routeId, date: cacheDate, time: 'hourly-weather' },
      { data: weather, expiresAt: new Date(Date.now() + CACHE_TTL_MS) },
      { upsert: true }
    );

    return weather;
  })();

  hourlyWeatherRequests.set(key, request);
  return request.finally(() => {
    if (hourlyWeatherRequests.get(key) === request) hourlyWeatherRequests.delete(key);
  });
}

export async function getRiskScore(routeId: string, date: string, time: string) {
  // Check cache
  const cached = await RiskCache.findOne({ routeId, date, time });
  if (cached) return cached.data;

  const weather = await getHourlyWeather(routeId, date);
  const targetHour = `${date}T${time}`.slice(0, 13);
  const marineIndex = weather.marineHours.findIndex(hour => hour.startsWith(targetHour));
  const forecastIndex = weather.forecastHours.findIndex(hour => hour.startsWith(targetHour));
  const waveM = marineIndex >= 0 ? (weather.waveHeights[marineIndex] ?? 0) : 0;
  const windKmh = forecastIndex >= 0 ? (weather.windsKmh[forecastIndex] ?? 0) : 0;
  const rainPct = forecastIndex >= 0 ? (weather.rainPcts[forecastIndex] ?? 0) : 0;

  const score = computeScore(waveM, windKmh, rainPct);
  const result = {
    routeId, date, time, score,
    level: riskLevel(score),
    reasons: { waveHeightM: Math.round(waveM * 10) / 10, windKmh: Math.round(windKmh), rainPct },
    source: weather.providerStatus === 'degraded' ? 'provider-unavailable-fallback' : 'open-meteo',
    providerStatus: weather.providerStatus ?? 'live',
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
  const dates: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }

  if (dates.length === 0) return { routeId, days, outlook: [] };

  const weather = await getHourlyWeather(routeId, dates[0]!, dates[dates.length - 1]!);
  const results = await Promise.all(dates.map(async date => {
    const cached = await RiskCache.findOne({ routeId, date, time: '08:00' });
    if (cached) return { date, ...(cached.data as { score: number; level: string }) };

    const targetHour = `${date}T08`;
    const marineIndex = weather.marineHours.findIndex(hour => hour.startsWith(targetHour));
    const forecastIndex = weather.forecastHours.findIndex(hour => hour.startsWith(targetHour));
    const waveM = marineIndex >= 0 ? (weather.waveHeights[marineIndex] ?? 0) : 0;
    const windKmh = forecastIndex >= 0 ? (weather.windsKmh[forecastIndex] ?? 0) : 0;
    const rainPct = forecastIndex >= 0 ? (weather.rainPcts[forecastIndex] ?? 0) : 0;
    const score = computeScore(waveM, windKmh, rainPct);
    const result = {
      routeId,
      date,
      time: '08:00',
      score,
      level: riskLevel(score),
      reasons: { waveHeightM: Math.round(waveM * 10) / 10, windKmh: Math.round(windKmh), rainPct },
      source: weather.providerStatus === 'degraded' ? 'provider-unavailable-fallback' : 'open-meteo',
      providerStatus: weather.providerStatus ?? 'live',
      fetchedAt: new Date().toISOString(),
    };

    await RiskCache.findOneAndUpdate(
      { routeId, date, time: '08:00' },
      { data: result, expiresAt: new Date(Date.now() + CACHE_TTL_MS) },
      { upsert: true }
    );
    return result;
  }));

  return {
    routeId,
    days,
    outlook: results.map(({ date, score, level }) => ({ date, score, level })),
  };
}

export async function getMarineGrid(bbox: string, time: string) {
  // bbox = "minLat,minLon,maxLat,maxLon"
  const [minLat, minLon, maxLat, maxLon] = bbox.split(',').map(Number);
  const lat = ((minLat + maxLat) / 2).toFixed(4);
  const lon = ((minLon + maxLon) / 2).toFixed(4);
  const date = time ? time.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const targetHour = time && time.includes('T') ? time.slice(0, 13) : `${date}T08`;

  const cacheKey = `grid_${bbox}`;
  const cached = await RiskCache.findOne({ routeId: cacheKey, date, time: targetHour });
  if (cached) return cached.data;

  // Build an 8x8 coordinate grid (64 points) across bbox
  const GRID = 8;
  const dLat = (maxLat - minLat) / GRID;
  const dLon = (maxLon - minLon) / GRID;
  const gridLats: string[] = [];
  const gridLons: string[] = [];
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      gridLats.push((minLat + (i + 0.5) * dLat).toFixed(4));
      gridLons.push((minLon + (j + 0.5) * dLon).toFixed(4));
    }
  }

  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,swell_wave_height&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const gridMarineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${gridLats.join(',')}&longitude=${gridLons.join(',')}&hourly=wave_height&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;
  const gridForecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${gridLats.join(',')}&longitude=${gridLons.join(',')}&hourly=wind_speed_10m,cloud_cover&timezone=Asia%2FDhaka&start_date=${date}&end_date=${date}`;

  let responses;
  try {
    responses = await Promise.all([
      getWithRetry(marineUrl),
      getWithRetry(forecastUrl),
      getWithRetry(gridMarineUrl),
      getWithRetry(gridForecastUrl),
    ]);
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 429) {
      const stale = await RiskCache.findOne({ routeId: cacheKey }).sort({ expiresAt: -1 });
      if (stale) return stale.data;
      throw Object.assign(new Error('Weather data is temporarily unavailable because the provider is rate-limited. Please retry shortly.'), {
        status: 503,
        code: 'WEATHER_RATE_LIMITED',
      });
    }
    throw error;
  }

  const [{ data: marineData }, { data: forecastData }, { data: gridData }, { data: gridFData }] = responses;

  const gridArr = Array.isArray(gridData) ? gridData : [gridData];
  const gridFArr = Array.isArray(gridFData) ? gridFData : [gridFData];

  const points = gridArr.map(
    (
      item: { latitude?: number; longitude?: number; hourly?: { time?: string[]; wave_height?: (number | null)[] } },
      idx: number
    ) => {
      const times: string[] = item.hourly?.time ?? [];
      const waves: (number | null)[] = item.hourly?.wave_height ?? [];
      const hIdx = times.findIndex(t => t.startsWith(targetHour));
      const waveM = hIdx >= 0 ? (waves[hIdx] ?? null) : null;

      const fItem = gridFArr[idx] as {
        hourly?: { time?: string[]; wind_speed_10m?: (number | null)[]; cloud_cover?: (number | null)[] };
      } | undefined;
      const fTimes: string[] = fItem?.hourly?.time ?? [];
      const fIdx = fTimes.findIndex(t => t.startsWith(targetHour));
      const windKmh = fIdx >= 0 ? (fItem?.hourly?.wind_speed_10m?.[fIdx] ?? null) : null;
      const cloudPct = fIdx >= 0 ? (fItem?.hourly?.cloud_cover?.[fIdx] ?? null) : null;

      return {
        lat: parseFloat(gridLats[idx] ?? String(item.latitude ?? 0)),
        lon: parseFloat(gridLons[idx] ?? String(item.longitude ?? 0)),
        waveM,
        windKmh,
        cloudPct,
      };
    }
  );

  const result = {
    bbox,
    time,
    cellSize: { dLat, dLon },
    points,
    grid: {
      wave: marineData.hourly?.wave_height ?? [],
      wind: forecastData.hourly?.wind_speed_10m ?? [],
      swell: marineData.hourly?.swell_wave_height ?? [],
      times: marineData.hourly?.time ?? [],
    },
  };

  // Cache grid for 15 minutes per CLAUDE.md
  await RiskCache.findOneAndUpdate(
    { routeId: cacheKey, date, time: targetHour },
    { data: result, expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
    { upsert: true }
  );

  return result;
}

export async function getStormCells(bbox: string) {
  const date = new Date().toISOString().slice(0, 10);
  const hour = new Date().toISOString().slice(0, 13);
  const cacheKey = `storms_${bbox}`;
  const cached = await RiskCache.findOne({ routeId: cacheKey, date, time: hour });
  if (cached) return cached.data;

  // Return storm cell data based on precipitation forecast
  const [minLat, minLon, maxLat, maxLon] = bbox.split(',').map(Number);
  const lat = ((minLat + maxLat) / 2).toFixed(4);
  const lon = ((minLon + maxLon) / 2).toFixed(4);

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation,precipitation_probability&timezone=Asia%2FDhaka&forecast_days=1`;
  const { data } = await getWithRetry(url).catch(async error => {
    if (axios.isAxiosError(error) && error.response?.status === 429) {
      const stale = await RiskCache.findOne({ routeId: cacheKey }).sort({ expiresAt: -1 });
      if (stale) return { data: stale.data };
      throw Object.assign(new Error('Weather data is temporarily unavailable because the provider is rate-limited. Please retry shortly.'), {
        status: 503,
        code: 'WEATHER_RATE_LIMITED',
      });
    }
    throw error;
  });
  const precip: number[] = data.hourly?.precipitation ?? [];
  const maxPrecip = Math.max(0, ...precip);

  const cells = maxPrecip > 5 ? [
    {
      id: 'cell_1',
      center: { lat: parseFloat(lat) + 0.05, lon: parseFloat(lon) - 0.03 },
      radiusKm: Math.round(maxPrecip * 2),
      note: maxPrecip > 20 ? 'Heavy rain band near the route' : 'Light rain band near the route',
    }
  ] : [];

  const result = { bbox, cells, fetchedAt: new Date().toISOString() };
  await RiskCache.findOneAndUpdate(
    { routeId: cacheKey, date, time: hour },
    { data: result, expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
    { upsert: true }
  );

  return result;
}

export async function getVessels(routeId: string, date: string) {
  const start = new Date(`${date}T00:00:00+06:00`);
  const end = new Date(`${date}T23:59:59+06:00`);

  const tripFilter: Record<string, unknown> = { departureTime: { $gte: start, $lte: end } };
  if (routeId !== 'all') {
    const route = await Route.findOne({ routeId });
    if (!route) return { routeId, date, vessels: [] };
    tripFilter['routeId'] = route._id;
  }

  const trips = await Trip.find(tripFilter)
    .populate('vesselId', 'name type')
    .populate('operatorId', 'companyName')
    .populate('routeId', 'routeId');

  return {
    routeId,
    date,
    vessels: (trips as Array<{ _id: unknown; routeId: unknown; vesselId: unknown; departureTime: Date; arrivalTime: Date }>).map(t => ({
      tripId: t._id,
      routeId: (t.routeId as unknown as { routeId?: string })?.routeId ?? routeId,
      vessel: t.vesselId,
      departureTime: t.departureTime,
      arrivalTime: t.arrivalTime,
    })),
  };
}

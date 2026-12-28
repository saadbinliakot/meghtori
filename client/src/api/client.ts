export interface PortDTO {
  _id: string;
  code: string;
  name: string;
  nameBn: string;
  lat: number;
  lon: number;
  district: string;
}

export interface RouteDTO {
  _id: string;
  routeId: string;
  fromPort: PortDTO;
  toPort: PortDTO;
  distanceKm: number;
  usualDurationMin: number;
  waypoints?: { lat: number; lon: number }[];
}

export type RiskLevel = 'low' | 'moderate' | 'high' | 'extreme';

export interface RiskScoreDTO {
  routeId: string;
  date: string;
  time: string;
  score: number;
  level: RiskLevel;
  reasons: {
    waveHeightM: number;
    windKmh: number;
    rainPct: number;
  };
  source: string;
  providerStatus?: 'live' | 'degraded';
  fetchedAt: string;
}

export interface RiskDeparturesDTO {
  routeId: string;
  date: string;
  departures: RiskScoreDTO[];
}

export interface RiskOutlookDTO {
  routeId: string;
  days: number;
  outlook: { date: string; score: number; level: RiskLevel }[];
}

export interface AdviceDTO {
  decision: 'go' | 'wait' | 'reroute';
  message: string;
  betterSlot: { date: string; time: string; score: number } | null;
}

export interface MarineGridPointDTO {
  lat: number;
  lon: number;
  waveM: number | null;
  windKmh?: number | null;
  cloudPct?: number | null;
}

export interface MarineGridDTO {
  bbox: string;
  time: string;
  cellSize?: { dLat: number; dLon: number };
  points?: MarineGridPointDTO[];
  grid: {
    wave: (number | null)[];
    wind: (number | null)[];
    swell: (number | null)[];
    times: string[];
  };
}

export interface StormCellDTO {
  id: string;
  center: { lat: number; lon: number };
  radiusKm: number;
  note: string;
}

export interface StormCellsDTO {
  bbox: string;
  cells: StormCellDTO[];
  fetchedAt: string;
}

export interface MapVesselDTO {
  tripId: string;
  routeId?: string;
  vessel: { _id: string; name: string; type: string };
  departureTime: string;
  arrivalTime: string;
}

export interface MapVesselsDTO {
  routeId: string;
  date: string;
  vessels: MapVesselDTO[];
}

export interface UserDTO {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  role: 'traveller' | 'operator' | 'admin';
  language: 'en' | 'bn';
}

export interface Module3PreferencesDTO {
  webPush: boolean;
  telegram: boolean;
  telegramChatId: string;
  language: 'en' | 'bn';
}

export interface SavedTripDTO {
  _id?: string;
  routeId: string;
  fromCode: string;
  toCode: string;
  date: string;
  time: string;
  latestForecast: Record<string, unknown>;
}

export interface SosEventDTO {
  lat: number;
  lon: number;
  accuracyM: number;
  emergencyContacts: string[];
}

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  searchPorts: (q: string, from?: string) => {
    const params = new URLSearchParams({ q });
    if (from) params.set('from', from);
    return request<PortDTO[]>(`/ports?${params.toString()}`);
  },

  findRoute: (from: string, to: string) =>
    request<RouteDTO>(`/routes?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

  listAllRoutes: () => request<RouteDTO[]>('/routes/all'),

  getRiskScore: (routeId: string, date: string, time: string) =>
    request<RiskScoreDTO>(
      `/risk/score?routeId=${encodeURIComponent(routeId)}&date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}`
    ),

  getRiskDepartures: (routeId: string, date: string) =>
    request<RiskDeparturesDTO>(
      `/risk/departures?routeId=${encodeURIComponent(routeId)}&date=${encodeURIComponent(date)}`
    ),

  getRiskOutlook: (routeId: string, days = 7) =>
    request<RiskOutlookDTO>(
      `/risk/outlook?routeId=${encodeURIComponent(routeId)}&days=${days}`
    ),

  getAdvice: (routeId: string, date: string, time: string, lang: 'en' | 'bn') =>
    request<AdviceDTO>('/advice', {
      method: 'POST',
      body: JSON.stringify({ routeId, date, time, lang }),
    }),

  getMarineGrid: (bbox: string, time: string) =>
    request<MarineGridDTO>(
      `/map/marine-grid?bbox=${encodeURIComponent(bbox)}&time=${encodeURIComponent(time)}`
    ),

  getStormCells: (bbox: string) =>
    request<StormCellsDTO>(`/map/storm-cells?bbox=${encodeURIComponent(bbox)}`),

  getMapVessels: (routeId: string, date: string) =>
    request<MapVesselsDTO>(
      `/map/vessels?routeId=${encodeURIComponent(routeId)}&date=${encodeURIComponent(date)}`
    ),

  getMe: () => request<UserDTO>('/auth/me'),

  login: (email: string, password: string) =>
    request<UserDTO>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (name: string, email: string, password: string, role: 'traveller' | 'operator' = 'traveller') =>
    request<UserDTO>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    }),

  updateMe: (patch: { name?: string; language?: 'en' | 'bn' }) =>
    request<UserDTO>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  getModule3Preferences: () => request<Module3PreferencesDTO>('/module3/preferences'),
  updateModule3Preferences: (preferences: Module3PreferencesDTO) =>
    request<Module3PreferencesDTO>('/module3/preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences),
    }),
  getModule3Trips: () => request<SavedTripDTO[]>('/module3/trips'),
  saveModule3Trip: (trip: SavedTripDTO) =>
    request<SavedTripDTO>('/module3/trips', {
      method: 'POST',
      body: JSON.stringify(trip),
    }),
  sendSos: (event: SosEventDTO) =>
    request<{ _id: string }>('/module3/sos', {
      method: 'POST',
      body: JSON.stringify(event),
    }),
};

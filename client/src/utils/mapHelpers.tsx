import { renderToStaticMarkup } from 'react-dom/server';
import L from 'leaflet';
import type { MarineGridPointDTO, RiskLevel } from '../api/client';
import { PixelSprite } from '../components/PixelSprite';

export const PIXEL_RES = 48;

export const NASA_GIBS_CLOUD_URL =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_Cloud_Top_Temp_Day/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png';

export const NASA_GIBS_RAIN_URL =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png';

export function nearestGridPoint(lat: number, lon: number, pts: MarineGridPointDTO[]): MarineGridPointDTO | null {
  let bestD = Infinity;
  let bestPt: MarineGridPointDTO | null = null;
  for (const p of pts) {
    const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
    if (d < bestD) {
      bestD = d;
      bestPt = p;
    }
  }
  return bestD < 0.2 ? bestPt : null;
}

export function todayBdDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

export function makePortDotIcon(label: string) {
  return L.divIcon({
    html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;"><span style="width:12px;height:12px;background:#2DE2C8;border:2px solid #0B1026;box-shadow:2px 2px 0 #0B1026;display:block;"></span><span style="margin-top:2px;padding:1px 4px;background:rgba(11,16,38,0.9);border:1px solid #6C63FF;color:#F4F1FF;font-family:'Pixelify Sans','Noto Sans Bengali',sans-serif;font-size:10px;white-space:nowrap;">${label}</span></div>`,
    className: '',
    iconSize: [96, 30],
    iconAnchor: [48, 6],
  });
}

export function makePortMarkerIcon(name: 'ferry' | 'palmIsland' | 'sailboat', scale: number, label?: string) {
  const spriteHtml = renderToStaticMarkup(<PixelSprite name={name} scale={scale} />);
  const tagHtml = label
    ? `<span style="margin-top:2px;padding:2px 5px;background:#0B1026;border:2px solid #6C63FF;color:#F4F1FF;font-family:'Press Start 2P','Noto Sans Bengali',monospace;font-size:9px;white-space:nowrap;">${label}</span>`
    : '';
  return L.divIcon({
    html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">${spriteHtml}${tagHtml}</div>`,
    className: '',
    iconSize: label ? [120, 44] : [36, 30],
    iconAnchor: label ? [60, 14] : [18, 15],
  });
}

export function makeDistanceBadgeIcon(kmText: string) {
  return L.divIcon({
    html: `<div style="padding:3px 7px;background:#FF4D8D;border:2px solid #0B1026;box-shadow:2px 2px 0 #0B1026;color:#0B1026;font-family:'Press Start 2P','Noto Sans Bengali',monospace;font-size:9px;white-space:nowrap;">${kmText}</div>`,
    className: '',
    iconSize: [88, 22],
    iconAnchor: [44, 11],
  });
}

export function makeRiskCircleIcon(score: number, level: RiskLevel) {
  const bg = level === 'low' ? '#5CE07A' : level === 'moderate' ? '#FFD93D' : '#FF4D8D';
  return L.divIcon({
    html: `<div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;background:${bg};border:3px solid #0B1026;box-shadow:3px 3px 0 #0B1026;color:#0B1026;font-family:'Press Start 2P',monospace;font-size:11px;">${score}</div>`,
    className: '',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

export function makeWindBadgeIcon(windKmh: number) {
  return L.divIcon({
    html: `<div style="padding:2px 5px;background:rgba(11,16,38,0.88);border:2px solid #FFD93D;color:#FFD93D;font-family:'Pixelify Sans',sans-serif;font-size:11px;white-space:nowrap;">~ ${Math.round(windKmh)} km/h</div>`,
    className: '',
    iconSize: [74, 20],
    iconAnchor: [37, 10],
  });
}

export function pointAlongPath(pts: [number, number][], frac: number): [number, number] {
  if (pts.length === 0) return [0, 0];
  if (pts.length === 1) return pts[0]!;

  const segMeters: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = L.latLng(pts[i]!).distanceTo(L.latLng(pts[i + 1]!));
    segMeters.push(d);
    total += d;
  }
  if (total === 0) return pts[0]!;

  const target = total * frac;
  let acc = 0;
  for (let i = 0; i < segMeters.length; i++) {
    const seg = segMeters[i]!;
    if (acc + seg >= target) {
      const ratio = seg > 0 ? (target - acc) / seg : 0;
      const [aLat, aLon] = pts[i]!;
      const [bLat, bLon] = pts[i + 1]!;
      return [aLat + (bLat - aLat) * ratio, aLon + (bLon - aLon) * ratio];
    }
    acc += seg;
  }
  return pts[pts.length - 1]!;
}

export function pathDistanceKm(pts: [number, number][]): number {
  let meters = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    meters += L.latLng(pts[i]!).distanceTo(L.latLng(pts[i + 1]!));
  }
  return meters / 1000;
}

export function computeBbox(pts: [number, number][], minPad = 0.25): string {
  const lats = pts.map(p => p[0]);
  const lons = pts.map(p => p[1]);
  const minP = Math.min(...lats);
  const maxP = Math.max(...lats);
  const minL = Math.min(...lons);
  const maxL = Math.max(...lons);
  const padLat = Math.max(minPad, (maxP - minP) * 0.35);
  const padLon = Math.max(minPad, (maxL - minL) * 0.35);
  return `${(minP - padLat).toFixed(3)},${(minL - padLon).toFixed(3)},${(maxP + padLat).toFixed(3)},${(maxL + padLon).toFixed(3)}`;
}

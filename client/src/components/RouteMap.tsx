import { useEffect, useMemo, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import {
  api,
  type MapVesselDTO,
  type MarineGridDTO,
  type MarineGridPointDTO,
  type PortDTO,
  type RouteDTO,
  type StormCellDTO,
} from '../api/client';
import { PixelSprite } from './PixelSprite';

interface RouteMapProps {
  route: RouteDTO;
  date: string;
  time: string;
  lang: string;
}

const PIXEL_RES = 48; // 48x48 pixel blocks per 256x256 tile
const tileImgCache = new Map<string, HTMLImageElement>();

function tilePixelToLatLon(z: number, tx: number, ty: number, pxX: number, pxY: number): [number, number] {
  const n = 2 ** z;
  const xf = tx + (pxX + 0.5) / PIXEL_RES;
  const yf = ty + (pxY + 0.5) / PIXEL_RES;
  const lon = (xf / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * yf) / n))) * 180) / Math.PI;
  return [lat, lon];
}

function nearestWaveM(lat: number, lon: number, pts: MarineGridPointDTO[]): number | null {
  let bestD = Infinity;
  let bestVal: number | null = null;
  for (const p of pts) {
    if (p.waveM === null) continue;
    const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
    if (d < bestD) {
      bestD = d;
      bestVal = p.waveM;
    }
  }
  return bestD < 0.15 ? bestVal : null;
}

function waveRgb(waveM: number): [number, number, number] {
  if (waveM < 1.0) return [45, 226, 200];  // teal/green calm wave crest
  if (waveM < 2.0) return [255, 217, 61];  // sun yellow moderate
  return [255, 77, 141];                   // pink high
}

function makePortMarkerIcon(name: 'ferry' | 'palmIsland' | 'sailboat', scale: number, label?: string) {
  const spriteHtml = renderToStaticMarkup(<PixelSprite name={name} scale={scale} />);
  const tagHtml = label
    ? `<span style="margin-top:2px;padding:2px 5px;background:#0B1026;border:2px solid #6C63FF;color:#F4F1FF;font-family:'Press Start 2P','Noto Sans Bengali',monospace;font-size:9px;white-space:nowrap;">${label}</span>`
    : '';
  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
      ${spriteHtml}
      ${tagHtml}
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: label ? [120, 44] : [36, 30],
    iconAnchor: label ? [60, 18] : [18, 15],
  });
}

function makeDistanceBadgeIcon(kmText: string) {
  const html = `
    <div style="padding:3px 7px;background:#FF4D8D;border:2px solid #0B1026;box-shadow:2px 2px 0 #0B1026;color:#0B1026;font-family:'Press Start 2P','Noto Sans Bengali',monospace;font-size:9px;white-space:nowrap;">
      ${kmText}
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: [88, 22],
    iconAnchor: [44, 11],
  });
}

function pointAlongPath(pts: [number, number][], frac: number): [number, number] {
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

/**
 * Custom Leaflet GridLayer that turns real Esri tiles into 2D pixel art
 * and renders pixel wave crests strictly on water pixels (never over land).
 */
function PixelTerrainLayer({
  wavePoints,
  showWaves,
}: {
  wavePoints: MarineGridPointDTO[];
  showWaves: boolean;
}) {
  const map = useMap();
  const stateRef = useRef({ wavePoints, showWaves });
  const layerRef = useRef<L.GridLayer | null>(null);

  useEffect(() => {
    const offscreen = document.createElement('canvas');
    offscreen.width = PIXEL_RES;
    offscreen.height = PIXEL_RES;
    const offCtx = offscreen.getContext('2d', { willReadFrequently: true });

    const drawPixelTile = (img: HTMLImageElement, coords: L.Coords, tile: HTMLCanvasElement) => {
      const ctx = tile.getContext('2d');
      if (!ctx || !offCtx) return;

      offCtx.clearRect(0, 0, PIXEL_RES, PIXEL_RES);
      offCtx.drawImage(img, 0, 0, PIXEL_RES, PIXEL_RES);
      const frame = offCtx.getImageData(0, 0, PIXEL_RES, PIXEL_RES);
      const px = frame.data;

      const isWater = new Uint8Array(PIXEL_RES * PIXEL_RES);
      for (let i = 0; i < PIXEL_RES * PIXEL_RES; i++) {
        const r = px[i * 4]!;
        const g = px[i * 4 + 1]!;
        const b = px[i * 4 + 2]!;
        if (b - r > 12 && b >= g) {
          isWater[i] = 1;
        }
      }

      const { wavePoints: pts, showWaves: wavesOn } = stateRef.current;

      for (let y = 0; y < PIXEL_RES; y++) {
        for (let x = 0; x < PIXEL_RES; x++) {
          const idx = y * PIXEL_RES + x;
          const p = idx * 4;
          const dither = (x + y) % 2 === 0;

          if (isWater[idx]) {
            // Deep pixel sea base
            let r = dither ? 13 : 18;
            let g = dither ? 40 : 52;
            let b = dither ? 116 : 140;

            if (wavesOn) {
              // Subtle pixel wave crests ONLY in open water (not right against riverbank)
              const openWater =
                x > 0 && x < PIXEL_RES - 1 &&
                isWater[idx - 1] && isWater[idx + 1];

              if (openWater) {
                const hash = (x * 37 + y * 53 + coords.x * 11 + coords.y * 17) % 29;
                const isCrest = hash === 0 || (hash === 1 && x > 1 && isWater[idx - 2]);

                if (pts.length > 0 && (isCrest || (x + y) % 4 === 0)) {
                  const [lat, lon] = tilePixelToLatLon(coords.z, coords.x, coords.y, x, y);
                  const wM = nearestWaveM(lat, lon, pts);
                  if (wM !== null) {
                    const [wr, wg, wb] = waveRgb(wM);
                    if (isCrest) {
                      r = wr;
                      g = wg;
                      b = wb;
                    } else {
                      // Soft pixel water tint (15%)
                      r = Math.round(r * 0.85 + wr * 0.15);
                      g = Math.round(g * 0.85 + wg * 0.15);
                      b = Math.round(b * 0.85 + wb * 0.15);
                    }
                  } else if (isCrest) {
                    // Calm river ripple highlight
                    r = 77;
                    g = 163;
                    b = 255;
                  }
                } else if (isCrest) {
                  r = 77;
                  g = 163;
                  b = 255;
                }
              }
            }

            px[p] = r;
            px[p + 1] = g;
            px[p + 2] = b;
          } else {
            const nearWater =
              (x > 0 && isWater[idx - 1]) ||
              (x < PIXEL_RES - 1 && isWater[idx + 1]) ||
              (y > 0 && isWater[idx - PIXEL_RES]) ||
              (y < PIXEL_RES - 1 && isWater[idx + PIXEL_RES]);

            if (nearWater) {
              px[p] = 230;
              px[p + 1] = 184;
              px[p + 2] = 106;
            } else {
              px[p] = dither ? 28 : 34;
              px[p + 1] = dither ? 124 : 139;
              px[p + 2] = dither ? 84 : 94;
            }
          }
          px[p + 3] = 255;
        }
      }

      offCtx.putImageData(frame, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, 0, 0, 256, 256);
    };

    const PixelGrid = L.GridLayer.extend({
      createTile(coords: L.Coords, done: L.DoneCallback) {
        const tile = document.createElement('canvas');
        tile.width = 256;
        tile.height = 256;

        const key = `${coords.z}/${coords.y}/${coords.x}`;
        const cached = tileImgCache.get(key);
        if (cached && cached.complete && cached.naturalWidth > 0) {
          drawPixelTile(cached, coords, tile);
          queueMicrotask(() => done(undefined, tile));
          return tile;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          tileImgCache.set(key, img);
          drawPixelTile(img, coords, tile);
          done(undefined, tile);
        };
        img.onerror = () => {
          const ctx = tile.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#0E2B7A';
            ctx.fillRect(0, 0, 256, 256);
          }
          done(undefined, tile);
        };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/${key}`;
        return tile;
      },
    });

    const layer = new (PixelGrid as unknown as { new (opts?: L.GridLayerOptions): L.GridLayer })({
      attribution: 'Tiles &copy; Esri',
      zIndex: 1,
    });
    layerRef.current = layer;
    layer.addTo(map);
    return () => {
      layer.remove();
      layerRef.current = null;
    };
  }, [map]);

  // Redraw cached pixel tiles instantly when wave data or toggle changes
  useEffect(() => {
    stateRef.current = { wavePoints, showWaves };
    layerRef.current?.redraw();
  }, [wavePoints, showWaves]);

  return null;
}

function FitAndScale({ points }: { points: [number, number][] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [52, 52], maxZoom: 11 });
  }, [map, points]);

  useEffect(() => {
    const scale = L.control.scale({ imperial: false, metric: true, position: 'bottomleft' });
    scale.addTo(map);
    return () => {
      scale.remove();
    };
  }, [map]);

  return null;
}

export function RouteMap({ route, date, time, lang }: RouteMapProps) {
  const { t } = useTranslation();
  const { fromPort, toPort } = route;

  const [grid, setGrid] = useState<MarineGridDTO | null>(null);
  const [storms, setStorms] = useState<StormCellDTO[]>([]);
  const [vessels, setVessels] = useState<MapVesselDTO[]>([]);

  const [showWaves, setShowWaves] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showBoats, setShowBoats] = useState(true);
  const [showStorms, setShowStorms] = useState(true);

  const label = (p: PortDTO) => (lang === 'bn' ? p.nameBn : p.name);

  const pathPoints = useMemo<[number, number][]>(() => {
    if (route.waypoints && route.waypoints.length >= 2) {
      return route.waypoints.map(w => [w.lat, w.lon]);
    }
    return [
      [fromPort.lat, fromPort.lon],
      [toPort.lat, toPort.lon],
    ];
  }, [route.waypoints, fromPort.lat, fromPort.lon, toPort.lat, toPort.lon]);

  const { pathKm, straightKm, midpoint } = useMemo(() => {
    let meters = 0;
    for (let i = 0; i < pathPoints.length - 1; i++) {
      meters += L.latLng(pathPoints[i]!).distanceTo(L.latLng(pathPoints[i + 1]!));
    }
    const directMeters = L.latLng(fromPort.lat, fromPort.lon).distanceTo(
      L.latLng(toPort.lat, toPort.lon)
    );
    return {
      pathKm: (meters / 1000).toFixed(1),
      straightKm: (directMeters / 1000).toFixed(1),
      midpoint: pointAlongPath(pathPoints, 0.5),
    };
  }, [pathPoints, fromPort.lat, fromPort.lon, toPort.lat, toPort.lon]);

  useEffect(() => {
    const lats = pathPoints.map(p => p[0]);
    const lons = pathPoints.map(p => p[1]);
    const minP = Math.min(...lats);
    const maxP = Math.max(...lats);
    const minL = Math.min(...lons);
    const maxL = Math.max(...lons);
    const padLat = Math.max(0.25, (maxP - minP) * 0.35);
    const padLon = Math.max(0.25, (maxL - minL) * 0.35);
    const bbox = `${(minP - padLat).toFixed(3)},${(minL - padLon).toFixed(3)},${(maxP + padLat).toFixed(3)},${(maxL + padLon).toFixed(3)}`;

    let active = true;
    Promise.all([
      api.getMarineGrid(bbox, `${date}T${time}:00Z`).catch(() => null),
      api.getStormCells(bbox).catch(() => null),
      api.getMapVessels(route.routeId, date).catch(() => null),
    ]).then(([gridRes, stormRes, vesselRes]) => {
      if (!active) return;
      if (gridRes) setGrid(gridRes);
      if (stormRes) setStorms(stormRes.cells);
      if (vesselRes) setVessels(vesselRes.vessels);
    });

    return () => { active = false; };
  }, [route.routeId, pathPoints, date, time]);

  const fromLabel = label(fromPort);
  const toLabel = label(toPort);

  const ferryIcon = useMemo(() => makePortMarkerIcon('ferry', 2.5, fromLabel), [fromLabel]);
  const islandIcon = useMemo(() => makePortMarkerIcon('palmIsland', 3.5, toLabel), [toLabel]);
  const boatIcon = useMemo(() => makePortMarkerIcon('sailboat', 2.5), []);
  const distIcon = useMemo(() => makeDistanceBadgeIcon(`${pathKm} KM`), [pathKm]);

  const midWave = useMemo(() => {
    if (!grid?.points?.length) return null;
    return nearestWaveM(midpoint[0], midpoint[1], grid.points);
  }, [grid, midpoint]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setShowWaves(v => !v)}
          className={`pixel-badge cursor-pointer px-2.5 py-1 text-[10px] ${showWaves ? 'bg-teal text-night' : 'bg-night text-muted border-edge'}`}
        >
          {t('risk.layerWaves')}
        </button>
        <button
          type="button"
          onClick={() => setShowLabels(v => !v)}
          className={`pixel-badge cursor-pointer px-2.5 py-1 text-[10px] ${showLabels ? 'bg-sky text-night' : 'bg-night text-muted border-edge'}`}
        >
          {t('risk.layerLabels')}
        </button>
        <button
          type="button"
          onClick={() => setShowBoats(v => !v)}
          className={`pixel-badge cursor-pointer px-2.5 py-1 text-[10px] ${showBoats ? 'bg-sun text-night' : 'bg-night text-muted border-edge'}`}
        >
          {t('risk.layerBoats')} ({vessels.length})
        </button>
        <button
          type="button"
          onClick={() => setShowStorms(v => !v)}
          className={`pixel-badge cursor-pointer px-2.5 py-1 text-[10px] ${showStorms ? 'bg-pink text-night' : 'bg-night text-muted border-edge'}`}
        >
          {t('risk.layerStorms')} ({storms.length})
        </button>
      </div>

      <div className="pixel-map relative h-80 w-full overflow-hidden border-4 border-edge md:h-96">
        <MapContainer
          center={midpoint}
          zoom={9}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          <FitAndScale points={pathPoints} />
          <PixelTerrainLayer wavePoints={grid?.points ?? []} showWaves={showWaves} />

          {showLabels && (
            <Pane name="googleLikeLabels" style={{ zIndex: 420, pointerEvents: 'none' }}>
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                opacity={0.75}
              />
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                opacity={0.95}
              />
            </Pane>
          )}

          {showStorms &&
            storms.map(cell => (
              <Circle
                key={cell.id}
                center={[cell.center.lat, cell.center.lon]}
                radius={cell.radiusKm * 1000}
                pathOptions={{ color: '#FF4D8D', weight: 3, dashArray: '6 6', fillColor: '#FF4D8D', fillOpacity: 0.22 }}
              >
                <Tooltip sticky>{cell.note}</Tooltip>
              </Circle>
            ))}

          {/* Actual river / coastal channel pathway */}
          <Polyline
            positions={pathPoints}
            pathOptions={{ color: '#FFD93D', weight: 4, dashArray: '8 8' }}
          >
            {midWave !== null && (
              <Tooltip sticky>{t('risk.waveCell', { m: midWave.toFixed(1) })}</Tooltip>
            )}
          </Polyline>

          {showBoats &&
            vessels.map((v, idx) => {
              const pos = pointAlongPath(pathPoints, (idx + 1) / (vessels.length + 1));
              const depStr = new Date(v.departureTime).toLocaleTimeString('en-BD', {
                timeZone: 'Asia/Dhaka',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <Marker key={v.tripId} position={pos} icon={boatIcon}>
                  <Popup>
                    {v.vessel?.name} · {depStr}
                  </Popup>
                </Marker>
              );
            })}

          <Marker position={midpoint} icon={distIcon} interactive={false} />

          <Marker position={[fromPort.lat, fromPort.lon]} icon={ferryIcon}>
            <Popup>{fromLabel} ({fromPort.code})</Popup>
          </Marker>
          <Marker position={[toPort.lat, toPort.lon]} icon={islandIcon}>
            <Popup>{toLabel} ({toPort.code})</Popup>
          </Marker>
        </MapContainer>

        {showStorms && storms[0] && (
          <div className="pointer-events-none absolute right-3 top-3 z-[500] max-w-52 border-2 border-pink bg-night/95 p-2.5 text-xs">
            <p className="font-pixel text-[9px] text-sun">RAIN BAND</p>
            <p className="mt-1 text-ink">{storms[0].note}</p>
          </div>
        )}
      </div>

      {/* River Path Distance & Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-edge/60 bg-night px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-ink">
            {t('risk.mapDistance')}: <strong className="text-sun">{pathKm} km</strong>
          </span>
          <span className="text-ink">
            {t('risk.waterwayDistance')}: <strong className="text-teal">{straightKm} km</strong>
          </span>
          <span className="text-ink">
            {t('risk.travelTime')}: <strong className="text-lav">~{route.usualDurationMin} min</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 border border-night bg-teal" /> {t('risk.waveLow')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 border border-night bg-sun" /> {t('risk.waveMod')}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 border border-night bg-pink" /> {t('risk.waveHigh')}
          </span>
        </div>
      </div>
    </div>
  );
}

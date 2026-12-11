import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import type { MarineGridPointDTO } from '../api/client';
import { nearestGridPoint, PIXEL_RES } from '../utils/mapHelpers';

const tileImgCache = new Map<string, HTMLImageElement>();

function tilePixelToLatLon(z: number, tx: number, ty: number, pxX: number, pxY: number): [number, number] {
  const n = 2 ** z;
  const xf = tx + (pxX + 0.5) / PIXEL_RES;
  const yf = ty + (pxY + 0.5) / PIXEL_RES;
  const lon = (xf / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * yf) / n))) * 180) / Math.PI;
  return [lat, lon];
}

function waveRgb(waveM: number): [number, number, number] {
  if (waveM < 1.0) return [45, 226, 200];
  if (waveM < 2.0) return [255, 217, 61];
  return [255, 77, 141];
}

/**
 * Custom Leaflet GridLayer converting Esri terrain tiles into 48x48 2D pixel art,
 * with optional water-only pixel wave crests.
 */
export function PixelTerrainLayer({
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
        if (b - r > 12 && b >= g) isWater[i] = 1;
      }

      const { wavePoints: pts, showWaves: wavesOn } = stateRef.current;

      for (let y = 0; y < PIXEL_RES; y++) {
        for (let x = 0; x < PIXEL_RES; x++) {
          const idx = y * PIXEL_RES + x;
          const p = idx * 4;
          const dither = (x + y) % 2 === 0;

          if (isWater[idx]) {
            let r = dither ? 13 : 18;
            let g = dither ? 40 : 52;
            let b = dither ? 116 : 140;

            if (wavesOn) {
              const openWater = x > 0 && x < PIXEL_RES - 1 && isWater[idx - 1] && isWater[idx + 1];
              if (openWater) {
                const hash = (x * 37 + y * 53 + coords.x * 11 + coords.y * 17) % 29;
                const isCrest = hash === 0 || (hash === 1 && x > 1 && isWater[idx - 2]);

                if (pts.length > 0 && (isCrest || (x + y) % 4 === 0)) {
                  const [lat, lon] = tilePixelToLatLon(coords.z, coords.x, coords.y, x, y);
                  const pt = nearestGridPoint(lat, lon, pts);
                  const wM = pt?.waveM ?? null;
                  if (wM !== null) {
                    const [wr, wg, wb] = waveRgb(wM);
                    if (isCrest) {
                      r = wr;
                      g = wg;
                      b = wb;
                    } else {
                      r = Math.round(r * 0.85 + wr * 0.15);
                      g = Math.round(g * 0.85 + wg * 0.15);
                      b = Math.round(b * 0.85 + wb * 0.15);
                    }
                  } else if (isCrest) {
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

  useEffect(() => {
    stateRef.current = { wavePoints, showWaves };
    layerRef.current?.redraw();
  }, [wavePoints, showWaves]);

  return null;
}

export function FitAndScale({ points, maxZoom = 11 }: { points: [number, number][]; maxZoom?: number }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    map.fitBounds(L.latLngBounds(points), { padding: [52, 52], maxZoom });
  }, [map, points, maxZoom]);

  useEffect(() => {
    const scale = L.control.scale({ imperial: false, metric: true, position: 'bottomleft' });
    scale.addTo(map);
    return () => {
      scale.remove();
    };
  }, [map]);

  return null;
}

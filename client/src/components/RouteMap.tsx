import { useEffect, useMemo, useState } from 'react';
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
} from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import {
  api,
  type MapVesselDTO,
  type MarineGridDTO,
  type PortDTO,
  type RouteDTO,
  type StormCellDTO,
} from '../api/client';
import { FitAndScale, PixelTerrainLayer } from './PixelMapLayers';
import {
  computeBbox,
  makeDistanceBadgeIcon,
  makePortMarkerIcon,
  nearestGridPoint,
  pathDistanceKm,
  pointAlongPath,
} from '../utils/mapHelpers';

interface RouteMapProps {
  route: RouteDTO;
  date: string;
  time: string;
  lang: string;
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
    const directMeters = L.latLng(fromPort.lat, fromPort.lon).distanceTo(
      L.latLng(toPort.lat, toPort.lon)
    );
    return {
      pathKm: pathDistanceKm(pathPoints).toFixed(1),
      straightKm: (directMeters / 1000).toFixed(1),
      midpoint: pointAlongPath(pathPoints, 0.5),
    };
  }, [pathPoints, fromPort.lat, fromPort.lon, toPort.lat, toPort.lon]);

  useEffect(() => {
    const bbox = computeBbox(pathPoints);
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
    return nearestGridPoint(midpoint[0], midpoint[1], grid.points)?.waveM ?? null;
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

      <div className="pixel-map relative isolate z-0 h-80 w-full overflow-hidden border-4 border-edge md:h-96">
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
            <p className="font-pixel text-[9px] text-sun">{t('stormMap.rainBandTitle')}</p>
            <p className="mt-1 text-ink">{storms[0].note}</p>
          </div>
        )}
      </div>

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

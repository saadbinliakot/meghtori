import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
  type RiskDeparturesDTO,
  type RiskLevel,
  type RiskScoreDTO,
  type RouteDTO,
  type StormCellDTO,
} from '../api/client';
import { Badge, Button, Panel } from '../components/PixelUI';
import { FitAndScale, PixelTerrainLayer } from '../components/PixelMapLayers';
import {
  computeBbox,
  makePortDotIcon,
  makePortMarkerIcon,
  makeRiskCircleIcon,
  makeWindBadgeIcon,
  NASA_GIBS_CLOUD_URL,
  NASA_GIBS_RAIN_URL,
  pointAlongPath,
  todayBdDate,
} from '../utils/mapHelpers';

const BD_OVERVIEW_POINTS: [number, number][] = [
  [20.5, 89.1],
  [23.85, 92.55],
];
const BD_OVERVIEW_BBOX = '20.400,90.100,23.800,92.600';

function badgeColor(level: RiskLevel): 'green' | 'sun' | 'pink' {
  if (level === 'low') return 'green';
  if (level === 'moderate') return 'sun';
  return 'pink';
}

function getRoutePoints(r: RouteDTO): [number, number][] {
  if (r.waypoints && r.waypoints.length >= 2) {
    return r.waypoints.map(w => [w.lat, w.lon]);
  }
  return [
    [r.fromPort.lat, r.fromPort.lon],
    [r.toPort.lat, r.toPort.lon],
  ];
}

function formatDhakaTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-BD', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StormMapPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Only show a route direction when explicitly opened from a checked/confirmed route URL
  const routeIdFromUrl = searchParams.get('routeId');
  const date = searchParams.get('date') ?? todayBdDate();
  const time = searchParams.get('time') ?? '08:00';

  const [routes, setRoutes] = useState<RouteDTO[]>([]);
  const [risk, setRisk] = useState<RiskScoreDTO | null>(null);
  const [departures, setDepartures] = useState<RiskDeparturesDTO | null>(null);
  const [grid, setGrid] = useState<MarineGridDTO | null>(null);
  const [storms, setStorms] = useState<StormCellDTO[]>([]);
  const [vessels, setVessels] = useState<MapVesselDTO[]>([]);

  // 4 weather toggles matching live storm map design
  const [showClouds, setShowClouds] = useState(true);
  const [showRain, setShowRain] = useState(true);
  const [showWaves, setShowWaves] = useState(true);
  const [showWind, setShowWind] = useState(false);

  // Load all routes (port coordinates/waypoints) + all vessels scheduled for date
  useEffect(() => {
    let active = true;
    Promise.all([
      api.listAllRoutes(),
      api.getMapVessels('all', date).catch(() => ({ routeId: 'all', date, vessels: [] })),
    ])
      .then(([routeList, vesselRes]) => {
        if (!active) return;
        setRoutes(routeList);
        setVessels(vesselRes.vessels);
      })
      .catch(() => {});

    return () => { active = false; };
  }, [date]);

  const selectedRoute = useMemo(
    () => (routeIdFromUrl ? routes.find(r => r.routeId === routeIdFromUrl) ?? null : null),
    [routes, routeIdFromUrl]
  );

  // Load weather grid & storms (for whole Bangladesh in overview, or active route when selected)
  useEffect(() => {
    let active = true;
    const bbox = selectedRoute ? computeBbox(getRoutePoints(selectedRoute), 0.4) : BD_OVERVIEW_BBOX;

    const weatherPromise = Promise.all([
      api.getMarineGrid(bbox, `${date}T${time}:00Z`).catch(() => null),
      api.getStormCells(bbox).catch(() => null),
    ]).then(([gridRes, stormRes]) => {
      if (!active) return;
      if (gridRes) setGrid(gridRes);
      if (stormRes) setStorms(stormRes.cells);
    });

    if (!selectedRoute) {
      return () => { active = false; };
    }

    const riskPromise = Promise.all([
      api.getRiskScore(selectedRoute.routeId, date, time).catch(() => null),
      api.getRiskDepartures(selectedRoute.routeId, date).catch(() => null),
    ]).then(([scoreRes, depRes]) => {
      if (!active) return;
      if (scoreRes) setRisk(scoreRes);
      if (depRes) setDepartures(depRes);
    });

    void Promise.all([weatherPromise, riskPromise]);
    return () => { active = false; };
  }, [selectedRoute, date, time]);

  const selectTime = (newTime: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('time', newTime);
    setSearchParams(next);
  };

  const clearSelectedRoute = () => {
    setRisk(null);
    setDepartures(null);
    setSearchParams({});
  };

  const selectRoute = (route: RouteDTO) => {
    const next = new URLSearchParams(searchParams);
    next.set('routeId', route.routeId);
    next.set('date', date);
    next.set('time', time);
    setSearchParams(next);
  };

  const portLabel = (p: PortDTO) => (i18n.language === 'bn' ? p.nameBn : p.name);

  // Unique list of Bangladesh ports for clean overview mode
  const allPorts = useMemo(() => {
    const map = new Map<string, PortDTO>();
    for (const r of routes) {
      if (!map.has(r.fromPort.code)) map.set(r.fromPort.code, r.fromPort);
      if (!map.has(r.toPort.code)) map.set(r.toPort.code, r.toPort);
    }
    return Array.from(map.values());
  }, [routes]);

  const routeMapById = useMemo(
    () => new Map(routes.map(r => [r.routeId, r])),
    [routes]
  );

  // Deduplicate by physical vessel so each unbooked boat sits stationed at its departure port
  const stationedBoats = useMemo(() => {
    const byVessel = new Map<string, { vessel: MapVesselDTO; homeRoute: RouteDTO }>();
    const sorted = [...vessels].sort(
      (a, b) => new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
    );
    for (const v of sorted) {
      const key = v.vessel?._id ?? v.tripId;
      const homeRoute = v.routeId ? routeMapById.get(v.routeId) : undefined;
      if (!homeRoute || byVessel.has(key)) continue;
      byVessel.set(key, { vessel: v, homeRoute });
    }
    return Array.from(byVessel.values());
  }, [vessels, routeMapById]);

  const fitPoints = useMemo<[number, number][]>(() => {
    if (selectedRoute) return getRoutePoints(selectedRoute);
    return BD_OVERVIEW_POINTS;
  }, [selectedRoute]);

  const boatIcon = useMemo(() => makePortMarkerIcon('sailboat', 2.5), []);

  const selectedMidpoint = useMemo(() => {
    if (!selectedRoute) return [22.15, 91.15] as [number, number];
    return pointAlongPath(getRoutePoints(selectedRoute), 0.5);
  }, [selectedRoute]);

  const scoreIcon = useMemo(() => {
    if (!selectedRoute || !risk) return null;
    return makeRiskCircleIcon(risk.score, risk.level);
  }, [selectedRoute, risk]);

  // Sample wind badges across the 8x8 grid so map stays uncluttered
  const windSamples = useMemo(() => {
    if (!showWind || !grid?.points?.length) return [];
    return grid.points.filter(
      (pt, idx) => idx % 9 === 0 && pt.windKmh !== null && pt.windKmh !== undefined
    );
  }, [showWind, grid]);

  const activeRouteVessels = useMemo(() => {
    if (!selectedRoute) return [];
    return vessels.filter(v => v.routeId === selectedRoute.routeId);
  }, [vessels, selectedRoute]);

  const toggleBtn = (active: boolean, activeClass: string) =>
    `pixel-badge cursor-pointer px-2.5 py-1 text-[10px] ${
      active ? `${activeClass} text-night` : 'bg-night text-muted border-edge'
    }`;

  return (
    <main className="relative h-[calc(100vh-64px)] min-h-[580px] w-full overflow-hidden bg-night">
      {/* Full-Screen Pixel Leaflet Map */}
      <div className="pixel-map relative isolate z-0 h-full w-full">
        <MapContainer
          center={selectedMidpoint}
          zoom={7}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          <FitAndScale points={fitPoints} maxZoom={selectedRoute ? 10 : 8} />
          <PixelTerrainLayer wavePoints={grid?.points ?? []} showWaves={showWaves} />

          {/* NASA GIBS Satellite Cloud Layer */}
          {showClouds && (
            <Pane name="gibsClouds" style={{ zIndex: 350, pointerEvents: 'none' }}>
              <TileLayer
                url={NASA_GIBS_CLOUD_URL}
                attribution="Imagery &copy; NASA GIBS"
                maxNativeZoom={6}
                opacity={0.55}
              />
            </Pane>
          )}

          {/* NASA GIBS Precipitation Layer */}
          {showRain && (
            <Pane name="gibsRain" style={{ zIndex: 360, pointerEvents: 'none' }}>
              <TileLayer
                url={NASA_GIBS_RAIN_URL}
                attribution="IMERG &copy; NASA GIBS"
                maxNativeZoom={6}
                opacity={0.5}
              />
            </Pane>
          )}

          {/* Real Roads & Place Labels */}
          <Pane name="googleLikeLabels" style={{ zIndex: 420, pointerEvents: 'none' }}>
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
              opacity={0.7}
            />
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              opacity={0.95}
            />
          </Pane>

          {/* Storm cells */}
          {showRain &&
            storms.map(cell => (
              <Circle
                key={cell.id}
                center={[cell.center.lat, cell.center.lon]}
                radius={cell.radiusKm * 1000}
                pathOptions={{
                  color: '#FF4D8D',
                  weight: 3,
                  dashArray: '6 6',
                  fillColor: '#FF4D8D',
                  fillOpacity: 0.24,
                }}
              >
                <Tooltip sticky>{cell.note}</Tooltip>
              </Circle>
            ))}

          {/* Wind speed indicators */}
          {windSamples.map((pt, idx) => (
            <Marker
              key={idx}
              position={[pt.lat, pt.lon]}
              icon={makeWindBadgeIcon(pt.windKmh!)}
              interactive={false}
            />
          ))}

          {/* Overview Mode: show clickable routes, docks, and stationed boats */}
          {!selectedRoute && (
            <>
              {routes.map(route => (
                <Polyline
                  key={route.routeId}
                  positions={getRoutePoints(route)}
                  pathOptions={{
                    color: '#FFD93D',
                    weight: 3,
                    opacity: 0.72,
                    dashArray: '8 8',
                  }}
                  eventHandlers={{
                    click: () => selectRoute(route),
                  }}
                >
                  <Tooltip sticky>
                    {portLabel(route.fromPort)} ➔ {portLabel(route.toPort)}
                    {' · '}
                    {t('stormMap.tapForRisk')}
                  </Tooltip>
                </Polyline>
              ))}

              {allPorts.map(port => (
                <Marker
                  key={port._id}
                  position={[port.lat, port.lon]}
                  icon={makePortDotIcon(portLabel(port))}
                >
                  <Popup>
                    <strong>{portLabel(port)}</strong> ({port.code})
                  </Popup>
                </Marker>
              ))}

              {stationedBoats.map(({ vessel, homeRoute }, idx) => {
                // Slight dock offset so boat icon sits clearly next to its port marker
                const pos: [number, number] = [
                  homeRoute.fromPort.lat - 0.035 - (idx % 2) * 0.015,
                  homeRoute.fromPort.lon + 0.035,
                ];
                return (
                  <Marker key={vessel.tripId} position={pos} icon={boatIcon}>
                    <Tooltip>{vessel.vessel?.name}</Tooltip>
                    <Popup>
                      <div className="space-y-1 text-xs">
                        <p><strong>{vessel.vessel?.name}</strong> ({vessel.vessel?.type})</p>
                        <p>{t('stormMap.dockedAt', { port: portLabel(homeRoute.fromPort) })}</p>
                        <p>{t('stormMap.nextDep', { time: formatDhakaTime(vessel.departureTime) })}</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </>
          )}

          {/* Confirmed / Checked Route Mode: show direction path, endpoints, risk score, and route boats */}
          {selectedRoute && (
            <>
              <Polyline
                positions={getRoutePoints(selectedRoute)}
                pathOptions={{
                  color: '#FFD93D',
                  weight: 5,
                  opacity: 1,
                  dashArray: '8 8',
                }}
              >
                <Tooltip sticky>
                  {portLabel(selectedRoute.fromPort)} ➔ {portLabel(selectedRoute.toPort)} ({selectedRoute.distanceKm} km)
                </Tooltip>
              </Polyline>

              <Marker
                position={[selectedRoute.fromPort.lat, selectedRoute.fromPort.lon]}
                icon={makePortMarkerIcon('ferry', 2.5, portLabel(selectedRoute.fromPort))}
              >
                <Popup>{portLabel(selectedRoute.fromPort)}</Popup>
              </Marker>
              <Marker
                position={[selectedRoute.toPort.lat, selectedRoute.toPort.lon]}
                icon={makePortMarkerIcon('palmIsland', 3.5, portLabel(selectedRoute.toPort))}
              >
                <Popup>{portLabel(selectedRoute.toPort)}</Popup>
              </Marker>
              {scoreIcon && (
                <Marker position={selectedMidpoint} icon={scoreIcon}>
                  <Tooltip>
                    {t('stormMap.currentScore')}: {risk?.score}/100
                  </Tooltip>
                </Marker>
              )}

              {activeRouteVessels.map((v, idx) => {
                const pos = pointAlongPath(getRoutePoints(selectedRoute), ((idx % 4) + 1) / 5);
                return (
                  <Marker key={v.tripId} position={pos} icon={boatIcon}>
                    <Popup>
                      <strong>{v.vessel?.name}</strong> · {formatDhakaTime(v.departureTime)}
                    </Popup>
                  </Marker>
                );
              })}
            </>
          )}
        </MapContainer>
      </div>

      {/* Floating Left Control Panel */}
      <aside className="absolute left-4 top-4 z-[500] w-72 max-w-[calc(100vw-2rem)] sm:w-80">
        <Panel className="space-y-4 p-4">
          <h1 className="pixel-title text-xs leading-relaxed text-ink">
            {selectedRoute
              ? `${portLabel(selectedRoute.fromPort)} ➔ ${portLabel(selectedRoute.toPort)}`
              : t('stormMap.title')}
          </h1>

          {/* 4 Layer Toggles */}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setShowClouds(v => !v)} className={toggleBtn(showClouds, 'bg-teal')}>
              {t('risk.layerClouds')}
            </button>
            <button type="button" onClick={() => setShowRain(v => !v)} className={toggleBtn(showRain, 'bg-sky')}>
              {t('risk.layerRain')}
            </button>
            <button type="button" onClick={() => setShowWaves(v => !v)} className={toggleBtn(showWaves, 'bg-lav')}>
              {t('risk.layerWaves')}
            </button>
            <button type="button" onClick={() => setShowWind(v => !v)} className={toggleBtn(showWind, 'bg-sun')}>
              {t('risk.layerWind')}
            </button>
          </div>

          {/* Unbooked Overview Panel: stationed boats list + Plan Trip CTA */}
          {!selectedRoute && (
            <>
              <div className="space-y-1.5">
                <p className="font-pixel text-[10px] text-teal">
                  {t('stormMap.stationedBoats', { count: stationedBoats.length })}
                </p>
                <div className="max-h-36 space-y-1 overflow-auto pr-1">
                  {stationedBoats.map(({ vessel, homeRoute }) => (
                    <div
                      key={vessel.tripId}
                      className="flex items-center justify-between border-2 border-edge/50 bg-night/50 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-medium text-ink">{vessel.vessel?.name}</span>
                      <span className="text-muted">
                        {portLabel(homeRoute.fromPort)} · {formatDhakaTime(vessel.departureTime)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-green" /> {t('stormMap.legendLow')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-sun" /> {t('stormMap.legendMed')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-pink" /> {t('stormMap.legendHigh')}
                </span>
              </div>

              <Link to="/plan" className="block">
                <Button variant="pink" className="w-full py-3">
                  {t('stormMap.planTripCta')}
                </Button>
              </Link>

              <p className="text-[11px] leading-snug text-muted">{t('stormMap.noDirectionHint')}</p>
            </>
          )}

          {/* Checked / Confirmed Route Panel: Departures risk list + View Advice + Show All Stations */}
          {selectedRoute && (
            <>
              {departures && (
                <div className="space-y-1.5">
                  {departures.departures.slice(0, 4).map(slot => (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => selectTime(slot.time)}
                      className={`flex w-full cursor-pointer items-center justify-between border-2 px-2.5 py-1.5 text-left text-sm ${
                        slot.time === time
                          ? 'border-teal bg-night'
                          : 'border-transparent bg-night/40 hover:border-edge'
                      }`}
                    >
                      <span className="text-ink">{slot.time}</span>
                      <Badge color={badgeColor(slot.level)}>
                        {t(`risk.shortLevels.${slot.level}`)} {slot.score}
                      </Badge>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-green" /> {t('stormMap.legendLow')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-sun" /> {t('stormMap.legendMed')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-pink" /> {t('stormMap.legendHigh')}
                </span>
              </div>

              <Link
                to={`/risk?routeId=${encodeURIComponent(selectedRoute.routeId)}&from=${encodeURIComponent(selectedRoute.fromPort.code)}&to=${encodeURIComponent(selectedRoute.toPort.code)}&date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}`}
                className="block"
              >
                <Button variant="pink" className="w-full py-3">
                  {t('stormMap.viewAdvice')}
                </Button>
              </Link>

              <Button type="button" variant="teal" onClick={clearSelectedRoute} className="w-full py-2.5">
                {t('stormMap.clearRoute')}
              </Button>
            </>
          )}
        </Panel>
      </aside>

      {/* Top-Right Rain Band Card */}
      {showRain && (
        <div className="pointer-events-none absolute right-4 top-4 z-[500] hidden max-w-60 border-4 border-pink bg-night/95 p-3 shadow-[4px_4px_0_0_#050816] sm:block">
          <p className="font-pixel text-[10px] text-sun">{t('stormMap.rainBandTitle')}</p>
          <p className="mt-1.5 text-xs leading-snug text-ink">
            {storms[0]?.note ?? t('stormMap.noStorm')}
          </p>
        </div>
      )}
    </main>
  );
}

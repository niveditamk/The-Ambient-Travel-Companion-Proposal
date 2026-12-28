import { useMemo, useState } from 'react';
import { Compass, Plane } from 'lucide-react';
import clsx from 'clsx';
import { computeFlightProgress, pointOnQuadraticArc, projectLatLon, resolveAirport } from './airports';

export interface RouteArcData {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  status: string;
  delayMinutes: number;
  scheduledDeparture: string | number;
  scheduledArrival: string | number;
  travellerName?: string;
  pArriveOnTime?: number;
  isAlternative?: boolean;
}

export function FlightRouteMap({
  routes,
  title = 'Global Airspace & Disruption Corridor Map',
  telemetryMode = 'SIMULATED_SCHEDULE',
  liveMarker,
  onSelectRoute,
  heightClass = 'h-72 sm:h-80',
}: Readonly<{
  routes: RouteArcData[];
  title?: string;
  telemetryMode?: 'SIMULATED_SCHEDULE' | 'LIVE_GPS';
  liveMarker?: { latitude: number; longitude: number; label: string };
  onSelectRoute?: (route: RouteArcData) => void;
  heightClass?: string;
}>) {
  const [selectedId, setSelectedId] = useState<string | null>(routes[0]?.id ?? null);

  const projectedRoutes = useMemo(() => {
    return routes.map((r) => {
      const orig = resolveAirport(r.origin);
      const dest = resolveAirport(r.destination);
      const p0 = projectLatLon(orig.lat, orig.lon);
      const p1 = projectLatLon(dest.lat, dest.lon);
      const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const cx = (p0.x + p1.x) / 2;
      const cy = (p0.y + p1.y) / 2 - Math.min(95, Math.max(24, dist * 0.24));
      const { percent, phase } = computeFlightProgress({
        scheduledDeparture: r.scheduledDeparture,
        scheduledArrival: r.scheduledArrival,
        status: r.status,
        delayMinutes: r.delayMinutes,
      });
      const marker = pointOnQuadraticArc(p0, cx, cy, p1, Math.max(0.08, Math.min(0.95, percent / 100)));
      return { route: r, orig, dest, p0, p1, cx, cy, percent, phase, marker };
    });
  }, [routes]);

  const uniqueAirports = useMemo(() => {
    const map = new Map<string, { code: string; city: string; name: string; x: number; y: number; disrupted: boolean }>();
    for (const item of projectedRoutes) {
      const disrupted = item.route.status === 'DISRUPTED' || item.route.status === 'CANCELLED' || item.route.delayMinutes >= 30;
      const prevO = map.get(item.orig.code);
      map.set(item.orig.code, {
        code: item.orig.code,
        city: item.orig.city,
        name: item.orig.name,
        x: item.p0.x,
        y: item.p0.y,
        disrupted: Boolean(prevO?.disrupted || disrupted),
      });
      const prevD = map.get(item.dest.code);
      map.set(item.dest.code, {
        code: item.dest.code,
        city: item.dest.city,
        name: item.dest.name,
        x: item.p1.x,
        y: item.p1.y,
        disrupted: Boolean(prevD?.disrupted || disrupted),
      });
    }
    return Array.from(map.values());
  }, [projectedRoutes]);

  const selected = projectedRoutes.find((r) => r.route.id === selectedId) ?? projectedRoutes[0] ?? null;
  const gpsPoint = liveMarker ? projectLatLon(liveMarker.latitude, liveMarker.longitude) : null;

  return (
    <div className="atc-surface-panel rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#D8E5F2] bg-[#EAF4FF]/65 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="h-4 w-4 text-[#2563EB] shrink-0" />
          <span className="text-xs font-semibold text-[#102A43] truncate">{title}</span>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-white border border-[#D8E5F2] text-[10px] font-mono font-semibold text-[#1E40AF]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
          {telemetryMode === 'LIVE_GPS' ? 'LIVE BROWSER GPS OVERLAY' : 'SIMULATED TELEMETRY · SCHEDULE-DERIVED'}
        </span>
      </div>

      <div className={clsx('relative w-full bg-[#EAF4FF]', heightClass)}>
        <svg viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid meet" className="w-full h-full">
          <g stroke="#CFE2F5" strokeWidth="0.7" strokeDasharray="3 5">
            {[110, 220, 330].map((y) => (
              <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} />
            ))}
            {[166, 333, 500, 666, 833].map((x) => (
              <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2="440" />
            ))}
          </g>

          {/* Continents in clean aviation cartographic steel-blue tint */}
          <g fill="#FFFFFF" stroke="#B7CFE8" strokeWidth="1">
            <path d="M90 105 L200 85 L270 112 L292 162 L245 208 L195 232 L152 204 L112 165 Z" />
            <path d="M235 268 L298 282 L332 332 L296 410 L262 418 L244 352 Z" />
            <path d="M448 88 L528 76 L568 108 L545 150 L488 156 L448 130 Z" />
            <path d="M452 178 L540 174 L585 224 L558 320 L504 354 L470 292 L444 232 Z" />
            <path d="M572 84 L748 76 L868 118 L880 184 L802 228 L698 234 L622 194 L570 148 Z" />
            <path d="M792 315 L882 310 L908 362 L862 396 L802 368 Z" />
          </g>

          {projectedRoutes.map(({ route, p0, p1, cx, cy, marker }) => {
            const isSelected = selected?.route.id === route.id;
            const isDisrupted = route.status === 'DISRUPTED' || route.status === 'CANCELLED' || route.delayMinutes >= 45;
            const isDelayed = route.delayMinutes > 0 && !isDisrupted;
            let strokeColor = '#2563EB';
            if (route.isAlternative) {
              strokeColor = '#1E40AF';
            } else if (isDisrupted) {
              strokeColor = '#DC2626';
            } else if (isDelayed) {
              strokeColor = '#F59E0B';
            }

            return (
              <g
                key={route.id}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedId(route.id);
                  onSelectRoute?.(route);
                }}
              >
                <path
                  d={`M ${p0.x} ${p0.y} Q ${cx} ${cy} ${p1.x} ${p1.y}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeOpacity={isSelected ? 0.95 : 0.45}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                  strokeDasharray={route.isAlternative ? '5 4' : '4 4'}
                />

                <g transform={`translate(${marker.x}, ${marker.y}) rotate(${marker.angleDeg})`}>
                  <circle r={isSelected ? 10 : 8} fill="#FFFFFF" stroke={strokeColor} strokeWidth="1.6" />
                  <path
                    d="M -4 -1 L 1 -1 L 4 0 L 1 1 L -4 1 L -2 4 L -3.5 4 L -2.5 0 L -3.5 -4 L -2 -4 Z"
                    fill={strokeColor}
                  />
                </g>
              </g>
            );
          })}

          {uniqueAirports.map((ap) => (
            <g key={ap.code}>
              <circle
                cx={ap.x}
                cy={ap.y}
                r="4"
                fill={ap.disrupted ? '#DC2626' : '#102A43'}
                stroke="#FFFFFF"
                strokeWidth="1.4"
              />
              <rect
                x={ap.x - 15}
                y={ap.y + 7}
                width="30"
                height="13"
                rx="3"
                fill="#102A43"
              />
              <text
                x={ap.x}
                y={ap.y + 16}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="8.5"
                fontFamily="monospace"
                fontWeight="700"
              >
                {ap.code}
              </text>
            </g>
          ))}

          {gpsPoint && (
            <g transform={`translate(${gpsPoint.x}, ${gpsPoint.y})`}>
              <circle r="10" fill="#2563EB" fillOpacity="0.2" />
              <circle r="4.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />
            </g>
          )}
        </svg>

        {selected && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:max-w-md rounded-lg border border-[#D8E5F2] bg-white/95 backdrop-blur-sm px-3.5 py-2 flex items-center justify-between gap-3 text-xs shadow-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono font-semibold text-[#102A43]">
                <Plane className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                <span>{selected.route.flightNumber}</span>
                <span className="text-[#2563EB]">
                  {selected.orig.code} → {selected.dest.code}
                </span>
              </div>
              <div className="text-[11px] text-[#52677D] truncate mt-0.5">
                {selected.phase} · {selected.percent}% complete
                {selected.route.travellerName ? ` · ${selected.route.travellerName}` : ''}
              </div>
            </div>
            <div className="text-right font-mono shrink-0">
              <div
                className={clsx(
                  'text-xs font-bold',
                  selected.route.delayMinutes > 0 ? 'text-[#DC2626]' : 'text-[#2563EB]'
                )}
              >
                {selected.route.delayMinutes > 0 ? `+${selected.route.delayMinutes}m` : 'ON TIME'}
              </div>
              {selected.route.pArriveOnTime != null && (
                <div className="text-[10px] text-[#52677D]">P(Arr) {selected.route.pArriveOnTime}%</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

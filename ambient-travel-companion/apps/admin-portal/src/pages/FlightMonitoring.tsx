import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Plane,
  Radio,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import {
  FlightRouteMap,
  FlightOperationsBoard,
  AirportWeatherAlert,
  FlightProgressTracker,
  DelayStatusBadge,
} from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api } from '../services/api';
import { sseClient } from '../services/sse';

interface LiveLocationState {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  speedKmh?: number;
  source: string;
  updatedAt: number;
  weather?: {
    source: string;
    weather: { temperature: number; condition: string; windSpeed: number; humidity: number };
  };
  routeToDestination?: {
    source: string;
    route: { name: string; durationMinutes: number; distanceKm: number; congestionLevel: string } | null;
  };
}

export function FlightMonitoring() {
  const { trips, loading: tripsLoading, refresh } = useTrips();
  const [tripId, setTripId] = useState('');
  const [pollerActive, setPollerActive] = useState(false);
  const [delayInputs, setDelayInputs] = useState<Record<string, number>>({});
  const [events, setEvents] = useState<Array<{ id: string; type: string; data: string; timestamp: number }>>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [liveLocation, setLiveLocation] = useState<LiveLocationState | null>(null);
  const [manualLat, setManualLat] = useState('37.6213');
  const [manualLon, setManualLon] = useState('-122.3790');
  const [watchingGps, setWatchingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips[0]!.id);
    }
  }, [tripId, trips]);

  const selectedTrip = trips.find((t) => t.id === tripId);

  const loadMonitorState = useCallback(async () => {
    if (!tripId) return;
    try {
      const [evts, poller, loc] = await Promise.all([
        api.getTripEvents(tripId),
        api.getPollerStatus(),
        api.getTripLocation(tripId).catch(() => null),
      ]);
      setEvents(evts);
      setPollerActive(poller.activePollers.includes(tripId));
      setLiveLocation(loc ?? null);
    } catch {
      // ignore transient error
    }
  }, [tripId]);

  useEffect(() => {
    void loadMonitorState();
  }, [loadMonitorState]);

  useEffect(() => {
    const unsub = sseClient.subscribe('location-update', (msg) => {
      if (msg.data?.tripId === tripId) {
        setLiveLocation(msg.data);
      }
    });
    return () => unsub();
  }, [tripId]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedTrip) return;
    const init: Record<string, number> = {};
    for (const leg of selectedTrip.flightLegs) {
      init[leg.id] = leg.delayMinutes;
    }
    setDelayInputs(init);
  }, [selectedTrip]);

  const pushCoordinates = async (
    lat: number,
    lon: number,
    source: 'BROWSER_GPS' | 'MANUAL',
    accuracyMeters?: number,
    speedMs?: number | null
  ) => {
    if (!tripId) return;
    setGpsError(null);
    try {
      const saved = await api.updateTripLocation(tripId, {
        latitude: lat,
        longitude: lon,
        accuracyMeters,
        speedKmh: speedMs != null ? Math.round(speedMs * 3.6) : undefined,
        source,
      });
      setLiveLocation(saved);
      setManualLat(lat.toFixed(4));
      setManualLon(lon.toFixed(4));
      await loadMonitorState();
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Failed to update live location');
    }
  };

  const handleCaptureBrowserGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Browser geolocation API is unavailable here. Use manual coordinates below.');
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void pushCoordinates(pos.coords.latitude, pos.coords.longitude, 'BROWSER_GPS', pos.coords.accuracy, pos.coords.speed);
      },
      (err) => {
        setGpsError(`Browser GPS lookup failed (${err.message}). Update coordinates manually below.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleToggleWatchGps = () => {
    if (watchingGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setWatchingGps(false);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Browser geolocation API is unavailable here.');
      return;
    }
    setGpsError(null);
    setWatchingGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void pushCoordinates(pos.coords.latitude, pos.coords.longitude, 'BROWSER_GPS', pos.coords.accuracy, pos.coords.speed);
      },
      (err) => {
        setGpsError(`Live GPS stream stopped: ${err.message}`);
        setWatchingGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  };

  const handleTogglePoller = async () => {
    if (!tripId) return;
    setBusy(true);
    setMessage(null);
    try {
      if (pollerActive) {
        await api.stopPoller(tripId);
        setPollerActive(false);
        setMessage(`Stopped background radar poller for ${tripId}`);
      } else {
        await api.startPoller(tripId);
        setPollerActive(true);
        setMessage(`Started background radar poller for ${tripId}`);
      }
      await loadMonitorState();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Poller toggle failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateDelay = async (legId: string) => {
    const minutes = delayInputs[legId] ?? 0;
    setBusy(true);
    setMessage(null);
    try {
      await api.updateFlightDelay(
        legId,
        minutes,
        minutes > 0 ? 'Operator radar disruption injection' : 'Cleared delay'
      );
      if (minutes >= 45) {
        await api.runOrchestration(tripId);
      }
      setMessage(`Updated flight leg delay to ${minutes}m and triggered agent evaluation.`);
      await Promise.all([refresh(), loadMonitorState()]);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to update flight delay');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Aircraft Takeoff Corridor Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
        <img
          src="/images/atc-control-tower.jpg"
          alt="Air Traffic Control Tower Overlooking Active Runways"
          className="w-full h-32 sm:h-36 object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/80 to-transparent p-5 flex flex-col justify-end">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
            Flight Radar &amp; Live Sector Telemetry
          </div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            Active Airspace Tracking, Weather Advisories &amp; Disruption Injection
          </h2>
        </div>
      </div>

      {/* Control Toolbar */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="monitor-trip-select" className="text-xs font-semibold uppercase tracking-wider text-[#52677D]">
              Tracked Trip
            </label>
            <select
              id="monitor-trip-select"
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              className="rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] min-w-[240px] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            <StatusIndicator status={pollerActive ? 'active' : 'inactive'} label={pollerActive ? 'Poller Running' : 'Poller Idle'} size="sm" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void loadMonitorState()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Button
              variant={pollerActive ? 'danger' : 'primary'}
              size="sm"
              loading={busy}
              disabled={!tripId}
              onClick={() => void handleTogglePoller()}
              leftIcon={<Radio className="h-3.5 w-3.5" />}
            >
              {pollerActive ? 'Stop Poller' : 'Start Poller'}
            </Button>
          </div>
        </div>
        {message && (
          <div className="mt-3 p-2.5 rounded-md bg-[#EAF4FF] border border-[#2563EB]/30 text-xs text-[#1E40AF] font-medium">
            {message}
          </div>
        )}
      </Card>

      {/* Interactive Flight Route Map & Weather Advisory */}
      <FlightRouteMap
        routes={(selectedTrip ? selectedTrip.flightLegs : trips.flatMap((t) => t.flightLegs)).map((leg) => ({
          id: leg.id,
          flightNumber: leg.flightNumber,
          origin: leg.origin,
          destination: leg.destination,
          status: leg.status,
          delayMinutes: leg.delayMinutes,
          scheduledDeparture: leg.scheduledDeparture,
          scheduledArrival: leg.scheduledArrival,
          travellerName: selectedTrip?.travellerName,
          pArriveOnTime: selectedTrip?.pArriveOnTime,
        }))}
        title="Tracked Flight Sector Telemetry & Airspace Route Map"
        telemetryMode={liveLocation?.source === 'BROWSER_GPS' ? 'LIVE_GPS' : 'SIMULATED_SCHEDULE'}
        liveMarker={
          liveLocation
            ? {
                latitude: liveLocation.latitude,
                longitude: liveLocation.longitude,
                label: liveLocation.source,
              }
            : undefined
        }
      />

      {selectedTrip?.flightLegs[0] && (
        <AirportWeatherAlert
          airportCode={selectedTrip.flightLegs[0].origin}
          condition={liveLocation?.weather?.weather?.condition}
          temperatureC={liveLocation?.weather?.weather?.temperature}
          windSpeedKmh={liveLocation?.weather?.weather?.windSpeed}
          delayMinutes={selectedTrip.flightLegs[0].delayMinutes}
          congestion={liveLocation?.routeToDestination?.route?.congestionLevel}
          source={liveLocation?.weather?.source || 'Flight Radar Poller Advisory'}
        />
      )}

      {/* Airport FIDS Departure & Arrival Board */}
      <FlightOperationsBoard
        flights={trips.flatMap((t) =>
          t.flightLegs.map((leg) => ({
            id: leg.id,
            tripId: t.id,
            flightNumber: leg.flightNumber,
            airline: leg.airline,
            origin: leg.origin,
            destination: leg.destination,
            scheduledDeparture: leg.scheduledDeparture,
            scheduledArrival: leg.scheduledArrival,
            gate: leg.gate,
            terminal: leg.terminal,
            status: leg.status,
            delayMinutes: leg.delayMinutes,
            pArriveOnTime: t.pArriveOnTime,
            travellerName: t.travellerName,
          }))
        )}
        selectedFlightId={selectedTrip?.flightLegs[0]?.id}
        onSelectFlight={(f) => {
          if (f.tripId) setTripId(f.tripId);
        }}
      />

      {/* Flight Leg Delay Simulator + Live GPS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card title="Flight Legs & Disruption Injection" subtitle="Modify live delay minutes in SQLite and dispatch the 8-agent swarm">
          {!selectedTrip ? (
            <p className="text-xs text-[#52677D]">Select a trip to inspect legs.</p>
          ) : (
            <div className="space-y-4">
              {selectedTrip.flightLegs.map((leg) => (
                <div key={leg.id} className="p-4 rounded-lg bg-[#F3F8FD] border border-[#D8E5F2] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Plane className="h-4 w-4 text-[#2563EB]" />
                      <span className="font-mono font-semibold text-[#102A43]">{leg.flightNumber}</span>
                      <span className="text-xs font-mono text-[#52677D]">
                        {leg.origin} → {leg.destination}
                      </span>
                    </div>
                    <DelayStatusBadge status={leg.status} delayMinutes={leg.delayMinutes} />
                  </div>

                  <FlightProgressTracker
                    origin={leg.origin}
                    destination={leg.destination}
                    flightNumber={leg.flightNumber}
                    scheduledDeparture={leg.scheduledDeparture}
                    scheduledArrival={leg.scheduledArrival}
                    status={leg.status}
                    delayMinutes={leg.delayMinutes}
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Sliders className="h-3.5 w-3.5 text-[#52677D]" />
                    <input
                      type="range"
                      min={0}
                      max={240}
                      step={5}
                      value={delayInputs[leg.id] ?? 0}
                      onChange={(e) => setDelayInputs((prev) => ({ ...prev, [leg.id]: Number(e.target.value) }))}
                      aria-label={`Delay minutes for ${leg.flightNumber}`}
                      className="flex-1 accent-[#2563EB]"
                    />
                    <span className="font-mono text-xs text-[#102A43] w-14 text-right tabular-nums font-semibold">
                      {delayInputs[leg.id] ?? 0}m
                    </span>
                    <Button size="sm" variant="primary" loading={busy} onClick={() => void handleUpdateDelay(leg.id)}>
                      Apply Delay
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Live Traveller GPS & Enriched Weather / Traffic" subtitle="HTML5 Geolocation or manual coordinate injection via /api/trips/:id/location">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={handleCaptureBrowserGps} leftIcon={<MapPin className="h-3.5 w-3.5" />}>
                Send Current GPS
              </Button>
              <Button
                size="sm"
                variant={watchingGps ? 'danger' : 'secondary'}
                onClick={handleToggleWatchGps}
                leftIcon={<Navigation className="h-3.5 w-3.5" />}
              >
                {watchingGps ? 'Stop Watch Stream' : 'Stream Live GPS'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void pushCoordinates(Number(manualLat), Number(manualLon), 'MANUAL')}
                leftIcon={<Compass className="h-3.5 w-3.5" />}
              >
                Push Coordinates
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gps-lat" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">
                  Latitude
                </label>
                <input
                  id="gps-lat"
                  type="number"
                  step="0.0001"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]"
                />
              </div>
              <div>
                <label htmlFor="gps-lon" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">
                  Longitude
                </label>
                <input
                  id="gps-lon"
                  type="number"
                  step="0.0001"
                  value={manualLon}
                  onChange={(e) => setManualLon(e.target.value)}
                  className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]"
                />
              </div>
            </div>

            {gpsError && (
              <div className="p-2.5 rounded-md bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">
                {gpsError}
              </div>
            )}

            {liveLocation ? (
              <div className="p-3.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#2563EB]">
                    {liveLocation.latitude.toFixed(4)}, {liveLocation.longitude.toFixed(4)} ({liveLocation.source})
                  </span>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${liveLocation.latitude}&mlon=${liveLocation.longitude}#map=12/${liveLocation.latitude}/${liveLocation.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                  >
                    Map <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {liveLocation.weather?.weather && (
                  <div className="flex items-center gap-2 text-[#102A43]">
                    <CloudRain className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>
                      {liveLocation.weather.weather.condition} · {liveLocation.weather.weather.temperature}°C · Wind {liveLocation.weather.weather.windSpeed}m/s ({liveLocation.weather.source})
                    </span>
                  </div>
                )}
                {liveLocation.routeToDestination?.route && (
                  <div className="text-[#52677D] font-mono text-[11px]">
                    Route: {liveLocation.routeToDestination.route.name} · {liveLocation.routeToDestination.route.durationMinutes}m ({liveLocation.routeToDestination.route.congestionLevel})
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#52677D]">No GPS fix stored yet for this trip.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Persisted Event Feed */}
      <Card title="Ordered Event Queue History" subtitle={`Showing ${events.length} persisted events for ${tripId || 'trip'}`}>
        {events.length === 0 ? (
          <p className="text-xs text-[#52677D]">No events recorded yet. Apply a delay or push GPS coordinates to emit events.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Badge variant={ev.type.includes('DELAY') ? 'danger' : 'info'} size="sm">
                    {ev.type}
                  </Badge>
                  <span className="font-mono text-[#102A43] truncate">{ev.data}</span>
                </div>
                <span className="font-mono text-[11px] text-[#52677D]">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

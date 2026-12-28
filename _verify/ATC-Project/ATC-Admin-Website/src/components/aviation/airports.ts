export interface AirportMeta {
  code: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
}

export const AIRPORT_CATALOG: Record<string, AirportMeta> = {
  SFO: { code: 'SFO', name: 'San Francisco Intl', city: 'San Francisco', lat: 37.6213, lon: -122.379 },
  LAX: { code: 'LAX', name: 'Los Angeles Intl', city: 'Los Angeles', lat: 33.9416, lon: -118.4085 },
  SEA: { code: 'SEA', name: 'Seattle-Tacoma', city: 'Seattle', lat: 47.4502, lon: -122.3088 },
  DEN: { code: 'DEN', name: 'Denver Intl', city: 'Denver', lat: 39.8561, lon: -104.6737 },
  DFW: { code: 'DFW', name: 'Dallas/Fort Worth', city: 'Dallas', lat: 32.8998, lon: -97.0403 },
  ORD: { code: 'ORD', name: "Chicago O'Hare", city: 'Chicago', lat: 41.9742, lon: -87.9073 },
  ATL: { code: 'ATL', name: 'Hartsfield-Jackson', city: 'Atlanta', lat: 33.6407, lon: -84.4277 },
  MIA: { code: 'MIA', name: 'Miami Intl', city: 'Miami', lat: 25.7959, lon: -80.287 },
  IAD: { code: 'IAD', name: 'Washington Dulles', city: 'Washington DC', lat: 38.9531, lon: -77.4565 },
  EWR: { code: 'EWR', name: 'Newark Liberty', city: 'Newark', lat: 40.6895, lon: -74.1745 },
  JFK: { code: 'JFK', name: 'John F. Kennedy Intl', city: 'New York', lat: 40.6413, lon: -73.7781 },
  BOS: { code: 'BOS', name: 'Logan Intl', city: 'Boston', lat: 42.3656, lon: -71.0096 },
  YYZ: { code: 'YYZ', name: 'Toronto Pearson', city: 'Toronto', lat: 43.6777, lon: -79.6248 },
  LHR: { code: 'LHR', name: 'London Heathrow', city: 'London', lat: 51.47, lon: -0.4543 },
  CDG: { code: 'CDG', name: 'Paris Charles de Gaulle', city: 'Paris', lat: 49.0097, lon: 2.5479 },
  AMS: { code: 'AMS', name: 'Amsterdam Schiphol', city: 'Amsterdam', lat: 52.3105, lon: 4.7683 },
  FRA: { code: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', lat: 50.0379, lon: 8.5622 },
  DXB: { code: 'DXB', name: 'Dubai Intl', city: 'Dubai', lat: 25.2532, lon: 55.3657 },
  DOH: { code: 'DOH', name: 'Hamad Intl', city: 'Doha', lat: 25.2731, lon: 51.6081 },
  DEL: { code: 'DEL', name: 'Indira Gandhi Intl', city: 'New Delhi', lat: 28.5562, lon: 77.1 },
  BOM: { code: 'BOM', name: 'Chhatrapati Shivaji', city: 'Mumbai', lat: 19.0896, lon: 72.8656 },
  BLR: { code: 'BLR', name: 'Kempegowda Intl', city: 'Bengaluru', lat: 13.1986, lon: 77.7066 },
  SIN: { code: 'SIN', name: 'Singapore Changi', city: 'Singapore', lat: 1.3644, lon: 103.9915 },
  HKG: { code: 'HKG', name: 'Hong Kong Intl', city: 'Hong Kong', lat: 22.308, lon: 113.9185 },
  NRT: { code: 'NRT', name: 'Tokyo Narita', city: 'Tokyo', lat: 35.772, lon: 140.3929 },
  HND: { code: 'HND', name: 'Tokyo Haneda', city: 'Tokyo', lat: 35.5494, lon: 139.7798 },
  SYD: { code: 'SYD', name: 'Sydney Kingsford Smith', city: 'Sydney', lat: -33.9399, lon: 151.1753 },
};

export function resolveAirport(codeRaw: string): AirportMeta {
  const code = (codeRaw || 'UNK').trim().toUpperCase().slice(0, 3);
  if (AIRPORT_CATALOG[code]) return AIRPORT_CATALOG[code]!;
  // Deterministic fallback coordinate inside habitable latitude band if unknown IATA appears
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) % 997;
  return {
    code,
    name: `${code} Regional Airport`,
    city: code,
    lat: 15 + ((hash % 40) - 10),
    lon: -110 + ((hash * 7) % 240),
  };
}

/** Equirectangular map projection into 1000x440 SVG coordinate space. */
export function projectLatLon(lat: number, lon: number, width = 1000, height = 440): { x: number; y: number } {
  const clampedLat = Math.max(-62, Math.min(76, lat));
  const x = ((lon + 180) / 360) * width;
  const y = ((76 - clampedLat) / (76 + 62)) * (height - 36) + 18;
  return { x, y };
}

/** Compute deterministic schedule-derived flight progress in [0.06, 0.96] when simulated. */
export function computeFlightProgress(params: {
  scheduledDeparture: string | number;
  scheduledArrival: string | number;
  status?: string;
  delayMinutes?: number;
  nowMs?: number;
}): { percent: number; phase: string; simulated: boolean } {
  const st = (params.status || '').toUpperCase();
  if (st === 'LANDED' || st === 'COMPLETED') {
    return { percent: 100, phase: 'ARRIVED AT GATE', simulated: false };
  }
  if (st === 'CANCELLED') {
    return { percent: 0, phase: 'CANCELLED', simulated: false };
  }
  const dep = new Date(params.scheduledDeparture).getTime();
  const arr = new Date(params.scheduledArrival).getTime() + (params.delayMinutes || 0) * 60_000;
  const now = params.nowMs ?? Date.now();
  if (Number.isFinite(dep) && Number.isFinite(arr) && arr > dep) {
    if (now <= dep) {
      const ratio = st === 'DELAYED' ? 0.14 : 0.1;
      return {
        percent: Math.round(ratio * 100),
        phase: st === 'DELAYED' ? 'GATE HOLD · DELAYED' : 'PRE-DEPARTURE',
        simulated: true,
      };
    }
    if (now >= arr) {
      return {
        percent: st === 'DISRUPTED' || st === 'DELAYED' ? 88 : 96,
        phase: st === 'DELAYED' ? 'ARRIVAL APPROACH (DELAYED)' : 'FINAL APPROACH',
        simulated: true,
      };
    }
    const elapsed = Math.max(0.08, Math.min(0.94, (now - dep) / (arr - dep)));
    return {
      percent: Math.round(elapsed * 100),
      phase: st === 'DELAYED' ? 'CRUISING · DELAYED' : 'ENROUTE CRUISE',
      simulated: true,
    };
  }
  return { percent: st === 'DELAYED' ? 42 : 58, phase: 'SIMULATED SECTOR', simulated: true };
}

/** Quadratic Bezier evaluation for placing aircraft along route arcs. */
export function pointOnQuadraticArc(
  p0: { x: number; y: number },
  cx: number,
  cy: number,
  p1: { x: number; y: number },
  t: number
): { x: number; y: number; angleDeg: number } {
  const u = 1 - t;
  const x = u * u * p0.x + 2 * u * t * cx + t * t * p1.x;
  const y = u * u * p0.y + 2 * u * t * cy + t * t * p1.y;
  const dx = 2 * u * (cx - p0.x) + 2 * t * (p1.x - cx);
  const dy = 2 * u * (cy - p0.y) + 2 * t * (p1.y - cy);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angleDeg };
}

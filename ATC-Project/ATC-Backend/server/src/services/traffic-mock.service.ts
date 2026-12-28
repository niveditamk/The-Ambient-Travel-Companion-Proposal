/**
 * Mock Traffic Service
 * Location-aware traffic routing for travel disruption scenarios
 */

export interface RouteOption {
  name: string;
  distanceKm: number;
  durationMinutes: number;
  durationInFreeFlowMinutes: number;
  congestionLevel: 'LIGHT' | 'MODERATE' | 'HEAVY' | 'SEVERE';
  segments: RouteSegment[];
}

export interface RouteSegment {
  name: string;
  distanceKm: number;
  durationMinutes: number;
  congestion: string;
}

export interface TrafficConditionsResult {
  overallLevel: 'LIGHT' | 'MODERATE' | 'HEAVY' | 'SEVERE';
  incidents: TrafficIncident[];
  averageSpeedKmh: number;
  freeFlowSpeedKmh: number;
}

export interface TrafficIncident {
  type: string;
  description: string;
  severity: string;
  location: string;
}

interface LatLon {
  lat: number;
  lon: number;
  name?: string;
}

function isNearJFK(loc: LatLon): boolean {
  return loc.lat >= 40.6 && loc.lat <= 40.7 && loc.lon >= -73.8 && loc.lon <= -73.7;
}

function isNearMidtownManhattan(loc: LatLon): boolean {
  return loc.lat >= 40.74 && loc.lat <= 40.77 && loc.lon >= -74.0 && loc.lon <= -73.96;
}

function isNearLAX(loc: LatLon): boolean {
  return loc.lat >= 33.9 && loc.lat <= 34.0 && loc.lon >= -118.45 && loc.lon <= -118.38;
}

export function estimateRoute(
  origin: LatLon,
  destination: LatLon,
  _departureTime?: string,
): { routes: RouteOption[] } {
  // JFK → Midtown Manhattan (Scenario B)
  if (
    (isNearJFK(origin) || origin.name?.includes('JFK')) &&
    (isNearMidtownManhattan(destination) || destination.name?.includes('Midtown'))
  ) {
    return {
      routes: [
        {
          name: 'Van Wyck Expressway → Queens Midtown Tunnel',
          distanceKm: 28,
          durationMinutes: 75,
          durationInFreeFlowMinutes: 35,
          congestionLevel: 'HEAVY',
          segments: [
            { name: 'JFK Airport Exit', distanceKm: 2, durationMinutes: 8, congestion: 'MODERATE' },
            { name: 'Van Wyck Expressway', distanceKm: 12, durationMinutes: 30, congestion: 'HEAVY' },
            { name: 'Queens Midtown Tunnel', distanceKm: 5, durationMinutes: 20, congestion: 'HEAVY' },
            { name: 'Midtown Manhattan', distanceKm: 9, durationMinutes: 17, congestion: 'SEVERE' },
          ],
        },
        {
          name: 'Belt Parkway → Brooklyn–Battery Tunnel',
          distanceKm: 35,
          durationMinutes: 85,
          durationInFreeFlowMinutes: 40,
          congestionLevel: 'SEVERE',
          segments: [
            { name: 'JFK Airport Exit', distanceKm: 2, durationMinutes: 8, congestion: 'MODERATE' },
            { name: 'Belt Parkway', distanceKm: 18, durationMinutes: 35, congestion: 'SEVERE' },
            { name: 'Brooklyn–Battery Tunnel', distanceKm: 4, durationMinutes: 18, congestion: 'HEAVY' },
            { name: 'FDR Drive to Midtown', distanceKm: 11, durationMinutes: 24, congestion: 'HEAVY' },
          ],
        },
      ],
    };
  }

  // LAX → Downtown LA
  if (isNearLAX(origin) || origin.name?.includes('LAX')) {
    return {
      routes: [
        {
          name: 'I-105 E → I-110 N',
          distanceKm: 22,
          durationMinutes: 55,
          durationInFreeFlowMinutes: 25,
          congestionLevel: 'MODERATE',
          segments: [
            { name: 'LAX Airport Exit', distanceKm: 3, durationMinutes: 10, congestion: 'MODERATE' },
            { name: 'I-105 East', distanceKm: 8, durationMinutes: 18, congestion: 'MODERATE' },
            { name: 'I-110 North', distanceKm: 11, durationMinutes: 27, congestion: 'HEAVY' },
          ],
        },
      ],
    };
  }

  // Default route
  const dist = 15 + Math.random() * 25;
  const freeFlow = Math.round(dist * 1.5);
  const duration = freeFlow + Math.round(Math.random() * 20);
  return {
    routes: [
      {
        name: 'Main Route',
        distanceKm: Math.round(dist),
        durationMinutes: duration,
        durationInFreeFlowMinutes: freeFlow,
        congestionLevel: duration / freeFlow > 1.5 ? 'MODERATE' : 'LIGHT',
        segments: [
          { name: 'Airport Exit', distanceKm: 2, durationMinutes: 5, congestion: 'LIGHT' },
          { name: 'Highway', distanceKm: Math.round(dist - 5), durationMinutes: duration - 10, congestion: 'LIGHT' },
          { name: 'City Streets', distanceKm: 3, durationMinutes: 5, congestion: 'MODERATE' },
        ],
      },
    ],
  };
}

export function getTrafficConditions(lat: number, lon: number, _radiusKm?: number): TrafficConditionsResult {
  // NYC area
  if (lat >= 40.5 && lat <= 41.0 && lon >= -74.5 && lon <= -73.5) {
    return {
      overallLevel: 'HEAVY',
      incidents: [
        { type: 'ACCIDENT', description: 'Multi-vehicle collision on I-495', severity: 'MAJOR', location: 'Queens Midtown Expressway' },
        { type: 'CONSTRUCTION', description: 'Lane closure on FDR Drive', severity: 'MINOR', location: 'FDR Drive Northbound' },
      ],
      averageSpeedKmh: 22,
      freeFlowSpeedKmh: 65,
    };
  }

  // Default
  return {
    overallLevel: 'LIGHT',
    incidents: [],
    averageSpeedKmh: 55,
    freeFlowSpeedKmh: 65,
  };
}

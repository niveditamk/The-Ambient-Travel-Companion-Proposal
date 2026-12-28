import { useState, useEffect, useCallback } from 'react';
import { api, ApiTrip, ApiFlightLeg, ApiMeeting, ApiDecisionRecord } from '../services/api';

export interface FlightLeg {
  id: string;
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  scheduledDeparture: string;
  scheduledArrival: string;
  actualDeparture?: string;
  actualArrival?: string;
  status: 'SCHEDULED' | 'ON_TIME' | 'DELAYED' | 'CANCELLED' | 'IN_AIR' | 'LANDED' | 'ENROUTE';
  delayMinutes: number;
  delayReason?: string;
  gate?: string;
  terminal?: string;
}

export interface Meeting {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  location: string;
  importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  attendees: string[];
}

export interface Trip {
  id: string;
  travellerId: string;
  travellerName: string;
  title: string;
  route: string;
  status: 'REGISTERED' | 'MONITORING' | 'DISRUPTED' | 'RECOVERING' | 'COMPLETED';
  departureDate: string;
  arrivalDate: string;
  delayMinutes: number;
  riskScore: number;
  pArriveOnTime: number;
  pConnection: number;
  impactScore: number;
  flightLegs: FlightLeg[];
  meetings: Meeting[];
  hotels: NonNullable<ApiTrip['hotelReservations']>;
  transportation: NonNullable<ApiTrip['transportation']>;
  updatedAt: string;
}

function epochToISO(epoch: number | null | undefined): string {
  if (!epoch) return new Date().toISOString();
  return new Date(epoch).toISOString();
}

function mapFlightLeg(leg: ApiFlightLeg): FlightLeg {
  return {
    id: leg.id,
    flightNumber: leg.flightNumber,
    airline: leg.airline || 'Carrier',
    origin: leg.departureAirport,
    destination: leg.arrivalAirport,
    scheduledDeparture: epochToISO(leg.scheduledDeparture),
    scheduledArrival: epochToISO(leg.scheduledArrival),
    actualDeparture: leg.actualDeparture ? epochToISO(leg.actualDeparture) : undefined,
    actualArrival: leg.actualArrival ? epochToISO(leg.actualArrival) : undefined,
    status: (leg.status as FlightLeg['status']) || 'SCHEDULED',
    delayMinutes: leg.delayMinutes ?? 0,
    delayReason: leg.delayReason ?? undefined,
    gate: leg.gate ?? undefined,
    terminal: leg.terminal ?? undefined,
  };
}

function mapMeeting(mtg: ApiMeeting): Meeting {
  return {
    id: mtg.id,
    title: mtg.title,
    startTime: epochToISO(mtg.scheduledStart),
    endTime: epochToISO(mtg.scheduledEnd),
    location: mtg.location || 'TBD',
    importance: (mtg.importance as Meeting['importance']) || 'MEDIUM',
    attendees: mtg.attendees ? mtg.attendees.map((a) => a.name) : [],
  };
}

function computeRoute(legs: ApiFlightLeg[]): string {
  if (!legs || legs.length === 0) return 'TBD';
  const sorted = [...legs].sort((a, b) => a.legOrder - b.legOrder);
  const airports = [sorted[0]!.departureAirport];
  for (const leg of sorted) {
    airports.push(leg.arrivalAirport);
  }
  return airports.join(' → ');
}

function deterministicRiskFromDelay(delayMinutes: number): number {
  if (delayMinutes <= 0) return 10;
  if (delayMinutes <= 15) return 25;
  if (delayMinutes <= 45) return 50;
  if (delayMinutes <= 90) return 75;
  return 90;
}

function deterministicPArriveFromDelay(delayMinutes: number): number {
  if (delayMinutes <= 0) return 96;
  if (delayMinutes <= 15) return 85;
  if (delayMinutes <= 45) return 65;
  if (delayMinutes <= 90) return 38;
  return 18;
}

function mapApiTripToTrip(raw: ApiTrip, decision: ApiDecisionRecord | null): Trip {
  const legs = (raw.flightLegs ?? []).map(mapFlightLeg);
  const meetings = (raw.meetings ?? []).map(mapMeeting);
  const maxDelay = legs.reduce((max, leg) => Math.max(max, leg.delayMinutes), 0);
  const traveller = raw.traveller
    ? `${raw.traveller.firstName} ${raw.traveller.lastName}`
    : raw.travellerId;

  const pArrive = decision?.pArriveByDeadline != null
    ? Math.round(decision.pArriveByDeadline * 100)
    : deterministicPArriveFromDelay(maxDelay);
  const pConn = decision?.pMakeNextLeg != null
    ? Math.round(decision.pMakeNextLeg * 100)
    : legs.length > 1
    ? deterministicPArriveFromDelay(maxDelay)
    : 100;
  const riskScore = decision?.riskMultiplier != null
    ? Math.min(100, Math.round((decision.riskMultiplier - 1) * 100))
    : deterministicRiskFromDelay(maxDelay);
  const impactScore = decision?.meetingWeight != null
    ? Math.round(decision.meetingWeight * 100)
    : meetings.some((m) => m.importance === 'CRITICAL')
    ? 95
    : meetings.some((m) => m.importance === 'HIGH')
    ? 80
    : 30;

  return {
    id: raw.id,
    travellerId: raw.travellerId,
    travellerName: traveller,
    title: raw.title,
    route: computeRoute(raw.flightLegs ?? []),
    status: (raw.status as Trip['status']) || 'MONITORING',
    departureDate: epochToISO(raw.startDate),
    arrivalDate: epochToISO(raw.endDate),
    delayMinutes: decision?.delayMinutes ?? maxDelay,
    riskScore,
    pArriveOnTime: pArrive,
    pConnection: pConn,
    impactScore,
    flightLegs: legs,
    meetings,
    hotels: raw.hotelReservations ?? [],
    transportation: raw.transportation ?? [],
    updatedAt: epochToISO(raw.updatedAt),
  };
}

export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isLive, setIsLive] = useState<boolean>(false);

  const fetchTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rawTrips = await api.getTrips();
      const sortedRaw = [...rawTrips].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const detailTargets = sortedRaw.slice(0, 25);
      const restTargets = sortedRaw.slice(25);
      const detailedHead = await Promise.all(
        detailTargets.map(async (t) => {
          const [detail, state] = await Promise.all([
            api.getTrip(t.id).catch(() => t),
            api.getOrchestrationState(t.id).catch(() => null),
          ]);
          return mapApiTripToTrip(detail, state?.latestDecision ?? null);
        })
      );
      const detailed = [...detailedHead, ...restTargets.map((t) => mapApiTripToTrip(t, null))];
      setTrips(detailed);
      setIsLive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach ATC API server');
      setTrips([]);
      setIsLive(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTrips();
  }, [fetchTrips]);

  const getTripById = useCallback(
    (id: string): Trip | undefined => trips.find((t) => t.id === id),
    [trips]
  );

  return {
    trips,
    loading,
    error,
    isLive,
    refresh: fetchTrips,
    getTripById,
  };
}

/**
 * Mock Flight Status Service
 * Returns realistic flight data for testing scenarios A-F
 */

export interface FlightStatusResult {
  currentStatus: string;
  estimatedLanding: string;
  delayMinutes: number;
  delayReason: string | null;
  gate: string | null;
  terminal: string | null;
  equipment: string | null;
  airline: string;
  departureAirport: string;
  arrivalAirport: string;
  scheduledDeparture: string;
  scheduledArrival: string;
}

export interface FlightHistoryEntry {
  timestamp: string;
  status: string;
  delayMinutes: number;
  reason: string | null;
}

const MOCK_FLIGHTS: Record<string, FlightStatusResult> = {
  // Scenario B: 90-min delay, mechanical issue — SFO→JFK
  AA100: {
    currentStatus: 'DELAYED',
    estimatedLanding: new Date(Date.now() + 4 * 3600000).toISOString(),
    delayMinutes: 90,
    delayReason: 'Mechanical issue — engine inspection required',
    gate: 'B22',
    terminal: '4',
    equipment: 'Boeing 777-300ER',
    airline: 'American Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'JFK',
    scheduledDeparture: new Date(Date.now() - 1 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 2.5 * 3600000).toISOString(),
  },
  // Scenario C: On time — LAX→ORD
  UA200: {
    currentStatus: 'ENROUTE',
    estimatedLanding: new Date(Date.now() + 2 * 3600000).toISOString(),
    delayMinutes: 0,
    delayReason: null,
    gate: 'A15',
    terminal: '1',
    equipment: 'Airbus A320neo',
    airline: 'United Airlines',
    departureAirport: 'LAX',
    arrivalAirport: 'ORD',
    scheduledDeparture: new Date(Date.now() - 2 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 2 * 3600000).toISOString(),
  },
  // Scenario D: Cancelled
  DL300: {
    currentStatus: 'CANCELLED',
    estimatedLanding: '',
    delayMinutes: 0,
    delayReason: 'Operational — crew availability',
    gate: null,
    terminal: null,
    equipment: 'Boeing 737-900',
    airline: 'Delta Air Lines',
    departureAirport: 'ATL',
    arrivalAirport: 'BOS',
    scheduledDeparture: new Date(Date.now() + 3 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 5.5 * 3600000).toISOString(),
  },
  // Scenario A: Minor 30-min delay — weather
  SW400: {
    currentStatus: 'DELAYED',
    estimatedLanding: new Date(Date.now() + 3 * 3600000).toISOString(),
    delayMinutes: 30,
    delayReason: 'Weather — thunderstorms in departure area',
    gate: 'C8',
    terminal: '2',
    equipment: 'Boeing 737 MAX 8',
    airline: 'Southwest Airlines',
    departureAirport: 'DEN',
    arrivalAirport: 'PHX',
    scheduledDeparture: new Date(Date.now() + 0.5 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 2.5 * 3600000).toISOString(),
  },
  // Scenario E: Multi-leg connection — first leg delayed
  UA550: {
    currentStatus: 'DELAYED',
    estimatedLanding: new Date(Date.now() + 2.5 * 3600000).toISOString(),
    delayMinutes: 75,
    delayReason: 'Air traffic control — flow restrictions',
    gate: 'D12',
    terminal: '3',
    equipment: 'Boeing 757-200',
    airline: 'United Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'DEN',
    scheduledDeparture: new Date(Date.now() - 0.5 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 1.5 * 3600000).toISOString(),
  },
  // Scenario E: Connecting flight — on time
  UA660: {
    currentStatus: 'SCHEDULED',
    estimatedLanding: new Date(Date.now() + 6 * 3600000).toISOString(),
    delayMinutes: 0,
    delayReason: null,
    gate: 'B38',
    terminal: '1',
    equipment: 'Airbus A319',
    airline: 'United Airlines',
    departureAirport: 'DEN',
    arrivalAirport: 'JFK',
    scheduledDeparture: new Date(Date.now() + 2.5 * 3600000).toISOString(),
    scheduledArrival: new Date(Date.now() + 6 * 3600000).toISOString(),
  },
};

export function getFlightStatus(flightNumber: string, _date?: string): FlightStatusResult {
  const upper = flightNumber.toUpperCase().replace(/\s/g, '');

  if (MOCK_FLIGHTS[upper]) {
    return { ...MOCK_FLIGHTS[upper] };
  }

  // Default: slight random delay for unknown flights
  const randomDelay = Math.floor(Math.random() * 20);
  return {
    currentStatus: randomDelay > 10 ? 'DELAYED' : 'SCHEDULED',
    estimatedLanding: new Date(Date.now() + 3 * 3600000 + randomDelay * 60000).toISOString(),
    delayMinutes: randomDelay,
    delayReason: randomDelay > 10 ? 'Minor operational delay' : null,
    gate: `G${Math.floor(Math.random() * 30) + 1}`,
    terminal: `${Math.floor(Math.random() * 4) + 1}`,
    equipment: 'Airbus A321',
    airline: 'Generic Airways',
    departureAirport: 'XXX',
    arrivalAirport: 'YYY',
    scheduledDeparture: new Date(Date.now()).toISOString(),
    scheduledArrival: new Date(Date.now() + 3 * 3600000).toISOString(),
  };
}

export function getFlightHistory(flightNumber: string): FlightHistoryEntry[] {
  const upper = flightNumber.toUpperCase().replace(/\s/g, '');
  const now = Date.now();

  if (upper === 'AA100') {
    return [
      { timestamp: new Date(now - 5 * 3600000).toISOString(), status: 'SCHEDULED', delayMinutes: 0, reason: null },
      { timestamp: new Date(now - 3 * 3600000).toISOString(), status: 'DELAYED', delayMinutes: 30, reason: 'Gate hold — incoming aircraft late' },
      { timestamp: new Date(now - 2 * 3600000).toISOString(), status: 'DELAYED', delayMinutes: 50, reason: 'Mechanical inspection initiated' },
      { timestamp: new Date(now - 1 * 3600000).toISOString(), status: 'DELAYED', delayMinutes: 75, reason: 'Mechanical issue — engine inspection required' },
      { timestamp: new Date(now).toISOString(), status: 'DELAYED', delayMinutes: 90, reason: 'Mechanical issue — engine inspection required' },
    ];
  }

  if (upper === 'DL300') {
    return [
      { timestamp: new Date(now - 4 * 3600000).toISOString(), status: 'SCHEDULED', delayMinutes: 0, reason: null },
      { timestamp: new Date(now - 2 * 3600000).toISOString(), status: 'DELAYED', delayMinutes: 45, reason: 'Crew scheduling issue' },
      { timestamp: new Date(now - 1 * 3600000).toISOString(), status: 'DELAYED', delayMinutes: 120, reason: 'No replacement crew available' },
      { timestamp: new Date(now - 0.5 * 3600000).toISOString(), status: 'CANCELLED', delayMinutes: 0, reason: 'Operational — crew availability' },
      { timestamp: new Date(now).toISOString(), status: 'CANCELLED', delayMinutes: 0, reason: 'Operational — crew availability' },
    ];
  }

  // Default history
  return [
    { timestamp: new Date(now - 4 * 3600000).toISOString(), status: 'SCHEDULED', delayMinutes: 0, reason: null },
    { timestamp: new Date(now - 3 * 3600000).toISOString(), status: 'SCHEDULED', delayMinutes: 0, reason: null },
    { timestamp: new Date(now - 2 * 3600000).toISOString(), status: 'BOARDING', delayMinutes: 0, reason: null },
    { timestamp: new Date(now - 1 * 3600000).toISOString(), status: 'DEPARTED', delayMinutes: 0, reason: null },
    { timestamp: new Date(now).toISOString(), status: 'ENROUTE', delayMinutes: 0, reason: null },
  ];
}

export interface ConnectionStatusResult {
  connectionFeasible: boolean;
  minimumConnectionTimeMin: number;
  availableTimeMin: number;
  terminalTransfer: boolean;
  gateDistance: string;
  recommendation: string;
}

export function getConnectionStatus(
  arrivalFlight: string,
  departureFlight: string,
  _date?: string,
): ConnectionStatusResult {
  const arrival = getFlightStatus(arrivalFlight);
  const departure = getFlightStatus(departureFlight);

  if (arrival.currentStatus === 'CANCELLED' || departure.currentStatus === 'CANCELLED') {
    return {
      connectionFeasible: false,
      minimumConnectionTimeMin: 45,
      availableTimeMin: 0,
      terminalTransfer: false,
      gateDistance: 'N/A',
      recommendation: 'Connection impossible — one or both flights cancelled',
    };
  }

  const arrivalTime = new Date(arrival.estimatedLanding).getTime();
  const departureTime = new Date(departure.scheduledDeparture).getTime();
  const availableMin = Math.round((departureTime - arrivalTime) / 60000);
  const minConnection = arrival.arrivalAirport === departure.departureAirport ? 45 : 90;
  const terminalTransfer = arrival.terminal !== departure.terminal;

  const effectiveMin = terminalTransfer ? minConnection + 15 : minConnection;
  const feasible = availableMin >= effectiveMin;

  return {
    connectionFeasible: feasible,
    minimumConnectionTimeMin: effectiveMin,
    availableTimeMin: Math.max(0, availableMin),
    terminalTransfer,
    gateDistance: terminalTransfer ? 'Different terminals — shuttle required' : 'Same terminal — walking distance',
    recommendation: feasible
      ? `Connection feasible with ${availableMin - effectiveMin}min buffer`
      : `Connection at risk — only ${availableMin}min available, need ${effectiveMin}min`,
  };
}

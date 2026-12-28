import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Briefcase,
  Calendar,
  Car,
  Check,
  Clock,
  HelpCircle,
  Hotel,
  MapPin,
  MessageSquareHeart,
  Plane,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  customerPortalApi,
  type CustomerApprovalRecord,
  type CustomerBookingRecord,
  type CustomerFlightLeg,
  type CustomerHotel,
  type CustomerMeeting,
  type CustomerRide,
  type CustomerTrip,
} from '../services/api';
import { useCustomerAuth } from '../contexts/AuthContext';

export function CustomerTripsPage({ historyOnly = false }: Readonly<{ historyOnly?: boolean }>) {
  const { id } = useParams<{ id: string }>();
  const [trips, setTrips] = useState<CustomerTrip[]>([]);
  const [selectedTrip, setSelectedTrip] = useState<CustomerTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [origin, setOrigin] = useState('MAA');
  const [destination, setDestination] = useState('DEL');
  const [flightNumber, setFlightNumber] = useState('AI 539');
  const [departureIso, setDepartureIso] = useState(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  const [msg, setMsg] = useState<string | null>(null);

  const loadTrips = async () => {
    setLoading(true);
    try {
      const list = await customerPortalApi.getTrips();
      setTrips(list);
      if (id) {
        const detail = await customerPortalApi.getTrip(id);
        setSelectedTrip(detail);
      } else if (list.length > 0 && !selectedTrip) {
        setSelectedTrip(list[0]!);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTrips();
  }, [id]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const depMs = new Date(departureIso).getTime();
    await customerPortalApi.createTrip({
      title: title.trim() || `${origin} to ${destination}`,
      flightNumber: flightNumber.trim() || 'AI 539',
      departureAirport: origin.trim().toUpperCase(),
      arrivalAirport: destination.trim().toUpperCase(),
      scheduledDeparture: new Date(Number.isFinite(depMs) ? depMs : Date.now() + 86_400_000).toISOString(),
    });
    setMsg('Trip and flight leg saved under your personal account.');
    setShowCreate(false);
    setTitle('');
    await loadTrips();
  };

  const displayed = historyOnly
    ? trips.filter((t) => t.status === 'COMPLETED' || t.status === 'CANCELLED')
    : trips;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#302B36]">
            {historyOnly ? 'Travel History' : 'My Trips & Complete Itineraries'}
          </h1>
          <p className="text-xs text-[#6B6275] mt-1">
            {historyOnly
              ? 'Completed and archived journeys under your personal account.'
              : 'Manage upcoming trips, connected legs, hotels, meetings, and ground transfers.'}
          </p>
        </div>
        {!historyOnly && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-xl bg-[#FFBC12] px-4 py-2.5 text-xs font-bold text-[#302B36]"
          >
            {showCreate ? 'Close Form' : '+ Create Trip'}
          </button>
        )}
      </div>

      {msg && (
        <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">
          {msg}
        </output>
      )}

      {showCreate && (
        <form onSubmit={(e) => void handleCreateTrip(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-6 grid sm:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="trp-title" className="block text-[11px] font-bold mb-1">Trip Title</label>
            <input id="trp-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Delhi Executive Visit" className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          </div>
          <div>
            <label htmlFor="trp-orig" className="block text-[11px] font-bold mb-1">Origin</label>
            <input id="trp-orig" value={origin} onChange={(e) => setOrigin(e.target.value.toUpperCase())} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs uppercase" />
          </div>
          <div>
            <label htmlFor="trp-dest" className="block text-[11px] font-bold mb-1">Destination</label>
            <input id="trp-dest" value={destination} onChange={(e) => setDestination(e.target.value.toUpperCase())} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs uppercase" />
          </div>
          <div>
            <label htmlFor="trp-flt" className="block text-[11px] font-bold mb-1">Flight No.</label>
            <input id="trp-flt" value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          </div>
          <div className="flex gap-2">
            <input type="datetime-local" value={departureIso} onChange={(e) => setDepartureIso(e.target.value)} className="flex-1 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-2 text-xs" />
            <button type="submit" className="rounded-xl bg-[#762197] px-4 py-2 text-xs font-bold text-white">Save</button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-xs text-[#6B6275]">Loading trips...</div>
      ) : displayed.length === 0 ? (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-8 text-center space-y-3">
          <Briefcase className="h-8 w-8 text-[#762197] mx-auto" />
          <div className="text-sm font-bold text-[#302B36]">No trips found in this view</div>
          <Link to="/flights" className="inline-block rounded-xl bg-[#FFBC12] px-5 py-2.5 text-xs font-bold text-[#302B36]">
            Book a Flight in Sandbox
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {displayed.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void customerPortalApi.getTrip(t.id).then(setSelectedTrip)}
                className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                  selectedTrip?.id === t.id ? 'border-[#762197] bg-[#F4E8FC]/55' : 'border-[#FFE5D5] bg-white hover:bg-[#FFF9F1]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#302B36]">{t.title}</span>
                  <span className="rounded-full bg-[#FFE5D5] px-2.5 py-0.5 text-[10px] font-bold text-[#302B36]">{t.status}</span>
                </div>
                <div className="text-xs text-[#6B6275] mt-1">{t.description || 'Personal ATC protected journey'}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {selectedTrip && (
              <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#302B36]">{selectedTrip.title}</h2>
                  <span className="rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">{selectedTrip.status}</span>
                </div>
                {(selectedTrip.flightLegs || []).map((leg) => (
                  <div key={leg.id} className="rounded-2xl border border-[#FFE5D5] bg-[#FFF9F1] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#762197]">{leg.flightNumber} · {leg.airline || 'Airline'}</div>
                      <div className="text-base font-bold font-mono text-[#302B36]">
                        {leg.departureAirport} ··· ✈ ··· {leg.arrivalAirport}
                      </div>
                    </div>
                    <div className="text-right text-[#6B6275]">
                      <div>Dep: {new Date(leg.scheduledDeparture).toLocaleString()}</div>
                      <div>Delay: {leg.delayMinutes || 0} min</div>
                    </div>
                  </div>
                ))}
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-3">
                    <div className="font-bold text-[#762197]">Hotels ({selectedTrip.hotelReservations?.length || 0})</div>
                    <div className="text-[#6B6275] mt-1">{selectedTrip.hotelReservations?.[0]?.hotelName || 'None attached'}</div>
                  </div>
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-3">
                    <div className="font-bold text-[#762197]">Meetings ({selectedTrip.meetings?.length || 0})</div>
                    <div className="text-[#6B6275] mt-1">{selectedTrip.meetings?.[0]?.title || 'None attached'}</div>
                  </div>
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-3">
                    <div className="font-bold text-[#762197]">Transfers ({selectedTrip.transportation?.length || 0})</div>
                    <div className="text-[#6B6275] mt-1">{selectedTrip.transportation?.[0]?.dropoffLocation || 'None attached'}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerBookingsPage() {
  const [bookings, setBookings] = useState<CustomerBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBookings = async () => {
    setLoading(true);
    try {
      setBookings(await customerPortalApi.getBookings());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBookings();
  }, []);

  const handleCancel = async (id: string) => {
    await customerPortalApi.cancelBooking(id);
    setNotice('Sandbox booking cancelled safely. Itinerary and expenses updated.');
    await loadBookings();
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#302B36]">My Bookings &amp; Manage Reservations</h1>
          <p className="text-xs text-[#6B6275] mt-1">All personal flight bookings created or linked under your account (Duffel Test Mode / Sandbox).</p>
        </div>
        <Link to="/flights" className="rounded-xl bg-[#FFBC12] px-4 py-2.5 text-xs font-bold text-[#302B36]">
          + Book New Flight
        </Link>
      </div>

      {notice && (
        <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">
          {notice}
        </output>
      )}

      {loading ? (
        <div className="text-xs text-[#6B6275]">Loading bookings...</div>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-8 text-center text-xs text-[#6B6275]">
          No bookings found yet. Visit <Link to="/flights" className="text-[#762197] font-bold underline">Search Flights</Link> to create a sandbox booking.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-3xl border border-[#FFE5D5] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#762197]">{b.bookingReference}</span>
                <span className="rounded-full bg-[#F4E8FC] px-2.5 py-0.5 text-[10px] font-bold text-[#762197]">{b.status}</span>
              </div>
              <div className="text-base font-bold text-[#302B36]">{b.title}</div>
              <div className="text-xs text-[#6B6275]">
                Provider: {b.provider} · Total: {b.currency} {b.totalAmount.toFixed(2)}
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#FFE5D5]">
                <Link to={`/trips/${b.tripId}`} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-1.5 text-xs font-bold text-[#302B36]">
                  View Itinerary
                </Link>
                {b.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => void handleCancel(b.id)}
                    className="rounded-xl border border-[#762197]/30 px-3 py-1.5 text-xs font-bold text-[#762197] hover:bg-[#F4E8FC]"
                  >
                    Cancel Booking
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerFlightTrackingPage() {
  const [flights, setFlights] = useState<CustomerFlightLeg[]>([]);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFlights = async () => {
    setLoading(true);
    try {
      setFlights(await customerPortalApi.getFlights());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFlights();
  }, []);

  const handleRefresh = async (id: string) => {
    setRefreshingId(id);
    try {
      await customerPortalApi.refreshFlight(id);
      await loadFlights();
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[10px] font-bold text-[#762197]">
            <MapPin className="h-3.5 w-3.5" /> Simulated Corridor Progress · Real Backend Flight Telemetry
          </span>
          <h1 className="text-2xl font-bold text-[#302B36] mt-1">Flight Status &amp; Route Progress</h1>
        </div>
      </div>

      {loading ? (
        <div className="text-xs text-[#6B6275]">Loading personal flight legs...</div>
      ) : flights.length === 0 ? (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-8 text-center text-xs text-[#6B6275]">
          No flights registered under your account yet.
        </div>
      ) : (
        <div className="space-y-4">
          {flights.map((f) => (
            <div key={f.id} className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-sm font-bold text-[#762197]">{f.flightNumber} · {f.airline || 'Airline'}</span>
                  <div className="text-lg font-bold font-mono text-[#302B36]">
                    {f.departureAirport} ····· ✈ ····· {f.arrivalAirport}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#FFE5D5] px-3 py-1 text-xs font-bold text-[#302B36]">
                    {(f.delayMinutes || 0) > 0 ? `${f.delayMinutes}m delay` : f.status || 'SCHEDULED'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRefresh(f.id)}
                    disabled={refreshingId === f.id}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFBC12] px-3 py-1.5 text-xs font-bold text-[#302B36]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingId === f.id ? 'animate-spin' : ''}`} />
                    Refresh Status
                  </button>
                </div>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#FFF9F1] border border-[#FFE5D5] overflow-hidden">
                <div className="h-full w-2/3 bg-gradient-to-r from-[#FFBC12] to-[#762197]" />
              </div>
              <div className="flex flex-wrap justify-between text-xs text-[#6B6275]">
                <span>Scheduled Dep: {new Date(f.scheduledDeparture).toLocaleString()}</span>
                <span>Estimated Arr: {new Date(f.scheduledArrival + (f.delayMinutes || 0) * 60_000).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerHotelsPage() {
  const [hotels, setHotels] = useState<CustomerHotel[]>([]);
  const [trips, setTrips] = useState<CustomerTrip[]>([]);
  const [tripId, setTripId] = useState('');
  const [hotelName, setHotelName] = useState('');
  const [address, setAddress] = useState('');
  const [roomType] = useState('Executive King');

  const load = async () => {
    const [h, t] = await Promise.all([customerPortalApi.getHotels(), customerPortalApi.getTrips()]);
    setHotels(h);
    setTrips(t);
    if (t[0] && !tripId) setTripId(t[0].id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !hotelName.trim()) return;
    await customerPortalApi.createHotel({
      tripId,
      hotelName: hotelName.trim(),
      address: address.trim() || undefined,
      roomType,
      checkIn: new Date(Date.now() + 86_400_000).toISOString(),
      checkOut: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    });
    setHotelName('');
    setAddress('');
    await load();
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Hotel className="h-5 w-5 text-[#762197]" /> Hotel Reservations</h1>
          <p className="text-xs text-[#6B6275] mt-1">Manage hotel stays synced to your flight arrival schedule.</p>
        </div>
        <img src="/images/business-lounge-hotel.svg" alt="Hotel lounge" className="h-16 w-28 rounded-xl object-cover border border-[#FFE5D5]" />
      </div>

      {trips.length > 0 && (
        <form onSubmit={(e) => void handleAdd(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-5 grid sm:grid-cols-4 gap-3 items-end">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input value={hotelName} onChange={(e) => setHotelName(e.target.value)} placeholder="Hotel Name" required className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="City / Address" className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-xl bg-[#FFBC12] px-4 py-2 text-xs font-bold text-[#302B36]">Add Hotel Stay</button>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {hotels.map((h) => (
          <div key={h.id} className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-1">
            <div className="font-bold text-sm text-[#302B36]">{h.hotelName}</div>
            <div className="text-xs text-[#6B6275]">{h.address || 'Linked Airport Hotel'} · {h.roomType || 'Standard'}</div>
            <div className="text-[11px] font-mono text-[#762197]">Ref: {h.confirmationNumber || h.id.slice(0, 8)}</div>
          </div>
        ))}
        {hotels.length === 0 && (
          <div className="rounded-2xl border border-[#FFE5D5] bg-white p-6 text-xs text-[#6B6275]">No hotel reservations yet.</div>
        )}
      </div>
    </div>
  );
}

export function CustomerMeetingsPage() {
  const [meetings, setMeetings] = useState<CustomerMeeting[]>([]);
  const [trips, setTrips] = useState<CustomerTrip[]>([]);
  const [tripId, setTripId] = useState('');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [importance, setImportance] = useState('HIGH');

  const load = async () => {
    const [m, t] = await Promise.all([customerPortalApi.getMeetings(), customerPortalApi.getTrips()]);
    setMeetings(m);
    setTrips(t);
    if (t[0] && !tripId) setTripId(t[0].id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !title.trim()) return;
    const start = Date.now() + 90_000_000;
    await customerPortalApi.createMeeting({
      tripId,
      title: title.trim(),
      location: location.trim() || undefined,
      importanceWeight: importance === 'CRITICAL' ? 0.95 : importance === 'HIGH' ? 0.8 : 0.5,
      scheduledStart: new Date(start).toISOString(),
      scheduledEnd: new Date(start + 3_600_000).toISOString(),
    });
    setTitle('');
    setLocation('');
    await load();
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Calendar className="h-5 w-5 text-[#762197]" /> Meetings &amp; Personal Calendar</h1>
        <p className="text-xs text-[#6B6275] mt-1">Appointments protected against flight disruptions by ATC impact reasoning.</p>
      </div>

      {trips.length > 0 && (
        <form onSubmit={(e) => void handleAdd(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-5 grid sm:grid-cols-4 gap-3 items-end">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting Title" required className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <select value={importance} onChange={(e) => setImportance(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
          </select>
          <button type="submit" className="rounded-xl bg-[#FFBC12] px-4 py-2 text-xs font-bold text-[#302B36]">Add Meeting</button>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {meetings.map((m) => (
          <div key={m.id} className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-1">
            <div className="flex justify-between">
              <span className="font-bold text-sm text-[#302B36]">{m.title}</span>
              <span className="rounded-full bg-[#F4E8FC] px-2.5 py-0.5 text-[10px] font-bold text-[#762197]">{m.importance}</span>
            </div>
            <div className="text-xs text-[#6B6275]">{m.location || 'Client Office'} · {new Date(m.scheduledStart).toLocaleString()}</div>
          </div>
        ))}
        {meetings.length === 0 && <div className="rounded-2xl border border-[#FFE5D5] bg-white p-6 text-xs text-[#6B6275]">No scheduled meetings yet.</div>}
      </div>
    </div>
  );
}

export function CustomerRidesPage() {
  const [rides, setRides] = useState<CustomerRide[]>([]);
  const [trips, setTrips] = useState<CustomerTrip[]>([]);
  const [tripId, setTripId] = useState('');
  const [dropoff, setDropoff] = useState('');

  const load = async () => {
    const [r, t] = await Promise.all([customerPortalApi.getRides(), customerPortalApi.getTrips()]);
    setRides(r);
    setTrips(t);
    if (t[0] && !tripId) setTripId(t[0].id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !dropoff.trim()) return;
    await customerPortalApi.createRide({
      tripId,
      dropoffLocation: dropoff.trim(),
      pickupLocation: 'Arrival Terminal Pickup Bay',
      scheduledPickup: new Date(Date.now() + 92_000_000).toISOString(),
    });
    setDropoff('');
    await load();
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Car className="h-5 w-5 text-[#762197]" /> Airport Transfers</h1>
        <p className="text-xs text-[#6B6275] mt-1">Ground pickups automatically coordinated around actual flight landing times.</p>
      </div>

      {trips.length > 0 && (
        <form onSubmit={(e) => void handleAdd(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-5 flex flex-wrap gap-3">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input value={dropoff} onChange={(e) => setDropoff(e.target.value)} placeholder="Dropoff destination" required className="flex-1 min-w-[200px] rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-xl bg-[#FFBC12] px-4 py-2 text-xs font-bold text-[#302B36]">Schedule Pickup</button>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {rides.map((r) => (
          <div key={r.id} className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-1 text-xs">
            <div className="font-bold text-sm text-[#302B36]">{r.pickupLocation} → {r.dropoffLocation}</div>
            <div className="text-[#6B6275]">{r.provider || 'Sandbox Chauffeur'} · {r.status || 'SCHEDULED'}</div>
          </div>
        ))}
        {rides.length === 0 && <div className="rounded-2xl border border-[#FFE5D5] bg-white p-6 text-xs text-[#6B6275]">No airport pickups scheduled.</div>}
      </div>
    </div>
  );
}

export function CustomerAssistantPage() {
  const [history, setHistory] = useState<
    Array<{ id: string; role: string; message: string; recommendedPlan?: { planId: string; status: string; title: string; estimatedCostUsd: number; timeSavedMinutes: number } | null }>
  >([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const load = async () => {
    const h = await customerPortalApi.getAssistantHistory();
    setHistory(
      h.map((item) => {
        let plan = null;
        if (item.metadataJson) {
          try {
            const parsed = JSON.parse(item.metadataJson) as { recommendedPlan?: typeof plan };
            plan = parsed.recommendedPlan || null;
          } catch {
            // ignore
          }
        }
        return { id: item.id, role: item.role, message: item.message, recommendedPlan: plan };
      })
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const ask = async (promptText: string) => {
    const q = promptText.trim();
    if (!q) return;
    setSending(true);
    setInput('');
    try {
      const reply = await customerPortalApi.askAssistant(q);
      setHistory((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'USER', message: q },
        { id: reply.id, role: 'ASSISTANT', message: reply.message, recommendedPlan: reply.recommendedPlan },
      ]);
    } finally {
      setSending(false);
    }
  };

  const decidePlan = async (planId: string, decision: 'APPROVE' | 'REJECT' | 'MODIFY') => {
    const res = await customerPortalApi.respondApproval(planId, { decision });
    setActionNotice(`Proposal decision recorded: ${res.status}`);
    await load();
  };

  const suggestions = [
    'What is my next flight?',
    'Is my flight delayed?',
    'Can I reach my meeting on time?',
    'Find an alternative flight',
    'How much will rescheduling cost?',
  ];

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197]">
            <Sparkles className="h-3.5 w-3.5" /> Connected to ATC Multi-Agent Reasoning
          </span>
          <h1 className="text-2xl font-bold text-[#302B36] mt-1">AI Travel Assistant</h1>
          <p className="text-xs text-[#6B6275] mt-1">Clear, customer-friendly answers built exclusively from your authenticated travel records.</p>
        </div>
        <MessageSquareHeart className="h-9 w-9 text-[#762197]" />
      </div>

      {actionNotice && (
        <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">
          {actionNotice}
        </output>
      )}

      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void ask(s)}
            className="rounded-full border border-[#FFE5D5] bg-white hover:bg-[#F4E8FC] px-3.5 py-1.5 text-xs font-semibold text-[#762197]"
          >
            {s}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4 min-h-[320px]">
        {history.length === 0 ? (
          <div className="text-xs text-[#6B6275]">Ask a question above or type below to check delays, connections, hotels, or recovery proposals.</div>
        ) : (
          history.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl p-4 text-xs leading-relaxed ${
                m.role === 'USER' ? 'bg-[#FFF9F1] border border-[#FFE5D5] ml-8' : 'bg-[#F4E8FC]/55 border border-[#762197]/20 mr-8'
              }`}
            >
              <div className="font-bold text-[#762197] mb-1">{m.role === 'USER' ? 'You' : 'ATC Travel Concierge'}</div>
              <div className="text-[#302B36] whitespace-pre-wrap">{m.message}</div>
              {m.recommendedPlan && m.recommendedPlan.status === 'PENDING' && (
                <div className="mt-3 pt-3 border-t border-[#FFE5D5] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void decidePlan(m.recommendedPlan!.planId, 'APPROVE')}
                    className="rounded-xl bg-[#FFBC12] px-3.5 py-1.5 font-bold text-[#302B36]"
                  >
                    Approve ({m.recommendedPlan.title})
                  </button>
                  <button
                    type="button"
                    onClick={() => void decidePlan(m.recommendedPlan!.planId, 'REJECT')}
                    className="rounded-xl border border-[#762197] px-3.5 py-1.5 font-bold text-[#762197]"
                  >
                    Reject
                  </button>
                  <Link
                    to="/approvals"
                    className="rounded-xl border border-[#FFE5D5] bg-white px-3.5 py-1.5 font-bold text-[#302B36]"
                  >
                    View Alternatives
                  </Link>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your next flight, meeting arrival, hotels, or alternative routes..."
          className="flex-1 rounded-2xl border border-[#FFE5D5] bg-white px-4 py-3 text-sm"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-2xl bg-[#FFBC12] hover:bg-[#e5a607] px-6 py-3 text-sm font-bold text-[#302B36]"
        >
          {sending ? 'Checking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
}

export function CustomerApprovalsPage({ view = 'approvals' }: Readonly<{ view?: 'approvals' | 'disruptions' | 'rescheduling' }>) {
  const [approvals, setApprovals] = useState<CustomerApprovalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setApprovals(await customerPortalApi.getApprovals());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const act = async (planId: string, decision: 'APPROVE' | 'REJECT' | 'MODIFY', optionIndex = 0) => {
    setBusyId(planId);
    setFeedback(null);
    try {
      const res = await customerPortalApi.respondApproval(planId, { decision, selectedOptionIndex: optionIndex });
      setFeedback(`Action saved securely by backend: ${res.status}`);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to process decision.');
    } finally {
      setBusyId(null);
    }
  };

  const titles: Record<string, string> = {
    approvals: 'Human Approval Centre',
    disruptions: 'Disruption Alerts & Recovery Protection',
    rescheduling: 'Alternative Flights & Itinerary Rescheduling',
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197]">
          <ShieldCheck className="h-3.5 w-3.5" /> Backend Authorization Enforced · Customer Consent Required
        </span>
        <h1 className="text-2xl font-bold text-[#302B36] mt-2">{titles[view]}</h1>
        <p className="text-xs text-[#6B6275] mt-1">
          Compare your original booking against recommended alternatives before any financial or booking change executes.
        </p>
      </div>

      {feedback && (
        <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">
          {feedback}
        </output>
      )}

      {loading ? (
        <div className="text-xs text-[#6B6275]">Loading recovery recommendations...</div>
      ) : approvals.length === 0 ? (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-8 text-center space-y-2">
          <AlertTriangle className="h-7 w-7 text-[#762197] mx-auto" />
          <div className="text-sm font-bold text-[#302B36]">No disruption proposals right now</div>
          <p className="text-xs text-[#6B6275]">When a flight disruption occurs on one of your trips, ATC compares alternatives and lists them here for your approval.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {approvals.map((ap) => {
            const firstOpt = ap.parsedOptions[0];
            const isPending = ap.status === 'PENDING' || ap.status === 'CHANGES_REQUESTED';
            return (
              <div key={ap.id} className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-base text-[#302B36]">
                    {firstOpt?.title || `Recovery Proposal #${ap.id.slice(0, 8)}`}
                  </div>
                  <span className="rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">
                    {ap.status}
                  </span>
                </div>

                <div className="grid md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1">
                    <div className="font-bold text-[#6B6275]">Original Journey</div>
                    {ap.originalFlights.map((fl) => (
                      <div key={fl.id} className="font-semibold text-[#302B36]">
                        {fl.flightNumber}: {fl.departureAirport} → {fl.arrivalAirport} ({fl.delayMinutes || 0}m delay)
                      </div>
                    ))}
                    <div className="text-[#6B6275] pt-1">
                      Affected Meetings: {ap.affectedMeetings.length}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F4E8FC]/45 border border-[#762197]/25 p-4 space-y-1">
                    <div className="font-bold text-[#762197]">Recommended Alternative</div>
                    <div className="font-semibold text-[#302B36]">{firstOpt?.description || 'Protected rebooking option'}</div>
                    <div className="text-[#6B6275]">
                      Additional Cost: USD {(firstOpt?.estimatedCostUsd ?? 0).toFixed(2)} · Time Saved: {firstOpt?.timeSavedMinutes ?? 0} min
                    </div>
                  </div>
                </div>

                {isPending && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#FFE5D5]">
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void act(ap.id, 'APPROVE', 0)}
                      className="rounded-xl bg-[#FFBC12] hover:bg-[#e5a607] px-5 py-2 text-xs font-bold text-[#302B36] inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void act(ap.id, 'REJECT')}
                      className="rounded-xl border border-[#762197] px-4 py-2 text-xs font-bold text-[#762197] inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === ap.id}
                      onClick={() => void act(ap.id, 'MODIFY', 1)}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-4 py-2 text-xs font-bold text-[#302B36] disabled:opacity-60"
                    >
                      Modify / Request Alternative
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CustomerNotificationsPage() {
  const [items, setItems] = useState<Array<{ id: string; subject: string | null; body: string; isRead: number; createdAt: number | null }>>([]);

  const load = async () => {
    setItems(await customerPortalApi.getNotifications());
  };
  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-5">
      <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Bell className="h-5 w-5 text-[#762197]" /> Travel Notifications</h1>
      <div className="space-y-3">
        {items.map((n) => (
          <div key={n.id} className="rounded-2xl border border-[#FFE5D5] bg-white p-4 flex items-start justify-between gap-4">
            <div className="text-xs space-y-1">
              <div className="font-bold text-[#302B36]">{n.subject || 'Flight & Travel Advisory'}</div>
              <div className="text-[#6B6275]">{n.body}</div>
            </div>
            {n.isRead === 0 && (
              <button
                type="button"
                onClick={() => void customerPortalApi.markNotificationRead(n.id).then(load)}
                className="rounded-xl bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197] shrink-0"
              >
                Mark Read
              </button>
            )}
          </div>
        ))}
        {items.length === 0 && <div className="rounded-2xl border border-[#FFE5D5] bg-white p-6 text-xs text-[#6B6275]">You have no unread travel notifications.</div>}
      </div>
    </div>
  );
}

export function CustomerExpensesPage() {
  const [data, setData] = useState<{ bookings: CustomerBookingRecord[]; recoveryExpenses: Array<{ id: string; category: string; normalizedUsd: number; costType: string; description: string }> } | null>(null);

  useEffect(() => {
    void customerPortalApi.getExpenses().then(setData);
  }, []);

  const totalBooked = (data?.bookings || []).filter((b) => b.status !== 'CANCELLED').reduce((acc, b) => acc + b.totalAmount, 0);

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Receipt className="h-5 w-5 text-[#762197]" /> Travel Expenses</h1>
          <p className="text-xs text-[#6B6275] mt-1">Sandbox bookings and verified recovery expense records.</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-[#6B6275]">Active Sandbox Spend</div>
          <div className="text-2xl font-bold text-[#762197]">USD {totalBooked.toFixed(2)}</div>
        </div>
      </div>

      <div className="space-y-3">
        {(data?.bookings || []).map((b) => (
          <div key={b.id} className="rounded-2xl border border-[#FFE5D5] bg-white p-4 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-[#302B36]">{b.title}</div>
              <div className="text-[#6B6275]">{b.bookingReference} · {b.status}</div>
            </div>
            <div className="font-bold text-[#762197]">{b.currency} {b.totalAmount.toFixed(2)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomerPreferencesPage() {
  const [mode, setMode] = useState<'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED'>('AI_ASSISTED');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    void customerPortalApi.getPreferences().then((res) => setMode(res.automationMode));
  }, []);

  const save = async (next: 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED') => {
    setMode(next);
    await customerPortalApi.updatePreferences({ automationMode: next });
    setSavedMsg(`Travel automation preference updated to ${next.replace('_', '-')}. Paid bookings still require your explicit approval.`);
  };

  const modes: Array<{ id: 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED'; title: string; desc: string }> = [
    { id: 'MANUAL', title: 'Manual Mode', desc: 'You initiate all flight searches and rebooking selections yourself.' },
    { id: 'AI_ASSISTED', title: 'AI-Assisted Mode (Recommended)', desc: 'AI agents detect disruptions and rank alternatives; you approve, reject, or modify every option.' },
    { id: 'AUTOMATED', title: 'Automated Monitoring Mode', desc: 'ATC monitors flights, runs risk models, and searches alternatives automatically while keeping financial approvals protected.' },
  ];

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2"><Sliders className="h-5 w-5 text-[#762197]" /> Travel Automation Preferences</h1>
        <p className="text-xs text-[#6B6275] mt-1">Choose how ATC handles monitoring and recovery preparation. Financial purchases always remain permission-gated.</p>
      </div>
      {savedMsg && <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">{savedMsg}</output>}
      <div className="grid md:grid-cols-3 gap-4">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => void save(m.id)}
            className={`text-left rounded-3xl border p-5 space-y-2 transition-colors ${
              mode === m.id ? 'border-[#762197] bg-[#F4E8FC]/60' : 'border-[#FFE5D5] bg-white hover:bg-[#FFF9F1]'
            }`}
          >
            <div className="font-bold text-sm text-[#302B36]">{m.title}</div>
            <p className="text-xs text-[#6B6275] leading-relaxed">{m.desc}</p>
            <div className="text-[11px] font-bold text-[#762197]">{mode === m.id ? 'Active Mode' : 'Select'}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CustomerProfileSettingsPage() {
  const { user, refreshSession } = useCustomerAuth();
  const [firstName, setFirstName] = useState(user?.name.split(' ')[0] || '');
  const [lastName, setLastName] = useState(user?.name.split(' ').slice(1).join(' ') || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await customerPortalApi.updateProfile({ firstName, lastName, phone });
    await refreshSession();
    setMsg('Profile updated.');
  };

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await customerPortalApi.changePassword({ currentPassword: curPw, newPassword: newPw, confirmPassword: confirmPw });
    setMsg(res.message);
    setCurPw('');
    setNewPw('');
    setConfirmPw('');
  };

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex items-center gap-3">
        <User className="h-6 w-6 text-[#762197]" />
        <div>
          <h1 className="text-2xl font-bold text-[#302B36]">Profile &amp; Account Settings</h1>
          <p className="text-xs text-[#6B6275]">{user?.email} · Personal Traveller Account</p>
        </div>
      </div>

      {msg && <output className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-bold text-[#302B36]">{msg}</output>}

      <form onSubmit={(e) => void saveProfile(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-3">
        <h2 className="text-base font-bold text-[#302B36]">Personal Contact Information</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="First name" className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Last name" className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile number" className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
        </div>
        <button type="submit" className="rounded-xl bg-[#FFBC12] px-5 py-2 text-xs font-bold text-[#302B36]">Save Profile</button>
      </form>

      <form onSubmit={(e) => void changePw(e)} className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-3">
        <h2 className="text-base font-bold text-[#302B36]">Change Password</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} placeholder="Current password" required className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password" required className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} placeholder="Confirm password" required className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
        </div>
        <button type="submit" className="rounded-xl bg-[#762197] px-5 py-2 text-xs font-bold text-white">Update Password</button>
      </form>
    </div>
  );
}

export function CustomerInfoPage({ section }: Readonly<{ section: 'about' | 'contact' | 'help' }>) {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="max-w-[950px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-7 space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197]">
          <Plane className="h-3.5 w-3.5" /> Ambient Travel Companion
        </span>
        <h1 className="text-2xl font-bold text-[#302B36]">
          {section === 'about' && 'About Ambient Travel Companion'}
          {section === 'contact' && 'Contact & Traveller Support'}
          {section === 'help' && 'Help Centre & Frequently Asked Questions'}
        </h1>
        <p className="text-sm text-[#6B6275] leading-relaxed">
          ATC continuously watches your upcoming commercial flights, predicts connection and meeting risks before disruptions escalate, and prepares verified alternative itineraries for your confirmation.
        </p>
      </div>

      {section === 'contact' ? (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4">
          {submitted ? (
            <output className="block rounded-2xl bg-[#F4E8FC] p-4 text-xs font-bold text-[#762197]">
              Support inquiry recorded locally for your account. Our desk responds via notification updates.
            </output>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubmitted(true);
              }}
              className="space-y-3"
            >
              <input required placeholder="Booking reference or topic" className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
              <textarea required rows={3} placeholder="How can our travel desk help?" className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
              <button type="submit" className="rounded-xl bg-[#FFBC12] px-5 py-2 text-xs font-bold text-[#302B36]">Submit Inquiry</button>
            </form>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-1.5">
            <div className="font-bold text-[#302B36] flex items-center gap-1.5"><HelpCircle className="h-4 w-4 text-[#762197]" /> Do bookings charge real cards?</div>
            <p className="text-[#6B6275]">No. All flights in this portal run through Duffel test-mode / Sandbox inventory with readback verification.</p>
          </div>
          <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-1.5">
            <div className="font-bold text-[#302B36] flex items-center gap-1.5"><Clock className="h-4 w-4 text-[#762197]" /> Can ATC rebook without my approval?</div>
            <p className="text-[#6B6275]">Paid rebookings, cancellations, and hotel changes require your explicit approval in the Human Approval Centre.</p>
          </div>
        </div>
      )}
    </div>
  );
}

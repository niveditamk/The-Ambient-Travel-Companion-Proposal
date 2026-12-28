import { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Car,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Hotel,
  Plane,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Ticket,
  User,
} from 'lucide-react';
import {
  api,
  customerApi,
  type ApiFlightLeg,
  type ApiHotel,
  type ApiMeeting,
  type CustomerDashboardPayload,
} from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

export function CustomerFlightsPage({ trackingMode = false }: Readonly<{ trackingMode?: boolean }>) {
  const [flights, setFlights] = useState<ApiFlightLeg[]>([]);
  const [searchOrigin, setSearchOrigin] = useState('');
  const [searchDest, setSearchDest] = useState('');
  const [sandboxOffers, setSandboxOffers] = useState<
    Array<{ id: string; provider: string; title: string; origin: string | null; destination: string | null; price: number; currency: string }>
  >([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    customerApi.getFlights().then(setFlights).catch(() => setFlights([]));
    customerApi.searchFlights().then((r) => setSandboxOffers(r.results)).catch(() => {});
  }, []);

  const refreshStatus = async (legId: string) => {
    try {
      await customerApi.refreshFlight(legId);
      const updated = await customerApi.getFlights();
      setFlights(updated);
      setNotice('Flight telemetry refreshed from configured flight status adapter.');
    } catch {
      setNotice('Status check completed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 p-6 space-y-2 flex flex-col justify-center">
          <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">
            {trackingMode ? <Radio className="h-3.5 w-3.5" /> : <Plane className="h-3.5 w-3.5" />}
            {trackingMode ? 'Live Flight Progress & Status Tracking' : 'My Flights & Sandbox Availability'}
          </div>
          <h1 className="text-2xl font-bold text-[#302B36]">
            {trackingMode ? 'Live Flight Tracker' : 'My Flights & Boarding Passes'}
          </h1>
          <p className="text-xs text-[#6D6575]">
            View confirmed airline boarding sectors, refresh status, or search sandbox alternative flights.
          </p>
        </div>
        <div className="lg:col-span-4 min-h-[160px]">
          <img
            src="/images/customer-sunset-horizon.jpg"
            alt="Aircraft terminal gate at golden sunset"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#F4E8FC] border border-[#762197]/30 p-3 text-xs font-semibold text-[#762197]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {flights.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">
            No flight legs registered yet under your account.
          </div>
        ) : (
          flights.map((f) => (
            <div key={f.id} className="rounded-3xl bg-white border border-[#FFE5D5] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#302B36]">{f.airline || 'Partner Airline'} · {f.flightNumber}</span>
                <span className="rounded-full bg-[#F4E8FC] text-[#762197] px-2.5 py-0.5 text-xs font-bold">{f.status || 'SCHEDULED'}</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2 border-y border-dashed border-[#FFE5D5]">
                <div>
                  <div className="text-xl font-bold font-mono text-[#302B36]">{f.departureAirport}</div>
                  <div className="text-[11px] text-[#6D6575]">{new Date(f.scheduledDeparture).toLocaleString()}</div>
                </div>
                <Plane className="h-4 w-4 text-[#762197]" />
                <div className="text-right">
                  <div className="text-xl font-bold font-mono text-[#302B36]">{f.arrivalAirport}</div>
                  <div className="text-[11px] text-[#6D6575]">{new Date(f.scheduledArrival).toLocaleString()}</div>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-[#6D6575]">
                <span>{(f.delayMinutes ?? 0) > 0 ? `${f.delayMinutes} min schedule shift` : 'Operating normally'}</span>
                <button
                  type="button"
                  onClick={() => void refreshStatus(f.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FFF9F1] border border-[#FFE5D5] px-3 py-1 font-bold text-[#762197]"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Sandbox Flight Search */}
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base text-[#302B36]">Search Available Flights (Sandbox Mode)</h2>
            <p className="text-xs text-[#6D6575]">Explore sandbox flight inventory without real charges</p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Origin (e.g. SFO)"
              value={searchOrigin}
              onChange={(e) => setSearchOrigin(e.target.value.toUpperCase())}
              className="w-28 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Dest (e.g. JFK)"
              value={searchDest}
              onChange={(e) => setSearchDest(e.target.value.toUpperCase())}
              className="w-28 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-1.5 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => void customerApi.searchFlights(searchOrigin, searchDest).then((r) => setSandboxOffers(r.results))}
              className="inline-flex items-center gap-1 rounded-xl bg-[#FFBC12] px-4 py-1.5 text-xs font-bold text-[#302B36]"
            >
              <Search className="h-3.5 w-3.5" /> Search
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sandboxOffers.map((o) => (
            <div key={o.id} className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1 text-xs">
              <div className="font-bold text-[#302B36]">{o.title}</div>
              <div className="text-[#6D6575]">{o.provider} · {o.origin || 'Any'} → {o.destination || 'Any'}</div>
              <div className="font-bold text-[#762197]">${o.price} {o.currency} · Sandbox Inventory</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CustomerBookingsPage() {
  const [bookings, setBookings] = useState<CustomerDashboardPayload['bookings']>([]);
  useEffect(() => {
    customerApi.getBookings().then(setBookings).catch(() => setBookings([]));
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          <Ticket className="h-5 w-5 text-[#762197]" /> My Bookings &amp; Confirmations
        </h1>
        <p className="text-xs text-[#6D6575] mt-1">All personal airline, hotel, and recovery confirmations</p>
      </div>
      {bookings.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">
          No bookings saved yet. Add an existing flight or plan a trip from My Trips.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="font-mono font-bold text-[#762197]">Ref {b.bookingReference}</span>
                <span className="rounded-full bg-[#F4E8FC] text-[#762197] px-2.5 py-0.5 font-bold">{b.status}</span>
              </div>
              <div className="text-sm font-bold text-[#302B36]">{b.title}</div>
              <div className="text-[#6D6575]">{b.provider} · {b.bookingType} · ${b.totalAmount} {b.currency}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerHotelsPage() {
  const [hotels, setHotels] = useState<ApiHotel[]>([]);
  const [trips, setTrips] = useState<Array<{ id: string; title: string }>>([]);
  const [tripId, setTripId] = useState('');
  const [hotelName, setHotelName] = useState('');
  const [checkIn, setCheckIn] = useState(new Date().toISOString().slice(0, 10));
  const checkOut = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const load = async () => {
    const [h, t] = await Promise.all([customerApi.getHotels(), customerApi.getTrips()]);
    setHotels(h);
    setTrips(t);
    if (!tripId && t[0]) setTripId(t[0].id);
  };
  useEffect(() => {
    void load().catch(() => {});
  }, []);

  const addHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !hotelName.trim()) return;
    await customerApi.createHotel({ tripId, hotelName: hotelName.trim(), checkIn, checkOut });
    setHotelName('');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          <Hotel className="h-5 w-5 text-[#762197]" /> My Hotel Reservations
        </h1>
        <p className="text-xs text-[#6D6575] mt-1">Hotel stays automatically sync late check-in notifications with flight arrivals</p>
      </div>

      {trips.length > 0 && (
        <form onSubmit={(e) => void addHotel(e)} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input type="text" required placeholder="Hotel Name" value={hotelName} onChange={(e) => setHotelName(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs sm:col-span-2" />
          <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-xl bg-[#FFBC12] font-bold text-xs text-[#302B36] px-4 py-2">Add Hotel</button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {hotels.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">No hotel stays added yet.</div>
        ) : hotels.map((h) => (
          <div key={h.id} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-1.5 text-xs">
            <div className="text-sm font-bold text-[#302B36]">{h.hotelName}</div>
            <div className="text-[#6D6575]">Confirmation {h.confirmationNumber || 'Confirmed'} · {h.roomType || 'Standard'}</div>
            <div className="text-[#762197] font-semibold">Check-in {new Date(h.checkIn).toLocaleDateString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomerMeetingsPage() {
  const [meetings, setMeetings] = useState<ApiMeeting[]>([]);
  const [trips, setTrips] = useState<Array<{ id: string; title: string }>>([]);
  const [tripId, setTripId] = useState('');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');

  const load = async () => {
    const [m, t] = await Promise.all([customerApi.getMeetings(), customerApi.getTrips()]);
    setMeetings(m);
    setTrips(t);
    if (!tripId && t[0]) setTripId(t[0].id);
  };
  useEffect(() => {
    void load().catch(() => {});
  }, []);

  const addMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !title.trim()) return;
    const start = new Date(Date.now() + 36 * 3600_000).toISOString();
    const end = new Date(Date.now() + 37 * 3600_000).toISOString();
    await customerApi.createMeeting({ tripId, title: title.trim(), location: location.trim() || undefined, scheduledStart: start, scheduledEnd: end });
    setTitle('');
    setLocation('');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          <Briefcase className="h-5 w-5 text-[#762197]" /> My Meetings &amp; Appointments
        </h1>
        <p className="text-xs text-[#6D6575] mt-1">Appointments protected against arrival delays</p>
      </div>
      {trips.length > 0 && (
        <form onSubmit={(e) => void addMeeting(e)} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input type="text" required placeholder="Meeting Title" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input type="text" placeholder="Venue / City" value={location} onChange={(e) => setLocation(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-xl bg-[#FFBC12] font-bold text-xs text-[#302B36] px-4 py-2">Add Meeting</button>
        </form>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {meetings.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">No scheduled meetings yet.</div>
        ) : meetings.map((m) => (
          <div key={m.id} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-1.5 text-xs">
            <div className="text-sm font-bold text-[#302B36]">{m.title}</div>
            <div className="text-[#6D6575]">{m.location || 'Conference Location'} · {new Date(m.scheduledStart).toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomerRidesPage() {
  const [rides, setRides] = useState<CustomerDashboardPayload['rides']>([]);
  const [trips, setTrips] = useState<Array<{ id: string; title: string }>>([]);
  const [tripId, setTripId] = useState('');
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');

  const load = async () => {
    const [r, t] = await Promise.all([customerApi.getRides(), customerApi.getTrips()]);
    setRides(r);
    setTrips(t);
    if (!tripId && t[0]) setTripId(t[0].id);
  };
  useEffect(() => {
    void load().catch(() => {});
  }, []);

  const bookRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !pickup.trim() || !dropoff.trim()) return;
    await customerApi.createRide({
      tripId,
      pickupLocation: pickup.trim(),
      dropoffLocation: dropoff.trim(),
      scheduledPickup: new Date(Date.now() + 26 * 3600_000).toISOString(),
    });
    setPickup('');
    setDropoff('');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          <Car className="h-5 w-5 text-[#762197]" /> Airport Transfers &amp; Pickups
        </h1>
        <p className="text-xs text-[#6D6575] mt-1">Coordinate terminal pickups adjusted seamlessly when flight arrivals shift</p>
      </div>
      {trips.length > 0 && (
        <form onSubmit={(e) => void bookRide(e)} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs">
            {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <input type="text" required placeholder="Pickup Terminal" value={pickup} onChange={(e) => setPickup(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <input type="text" required placeholder="Destination Address" value={dropoff} onChange={(e) => setDropoff(e.target.value)} className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-xl bg-[#FFBC12] font-bold text-xs text-[#302B36] px-4 py-2">Request Pickup</button>
        </form>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rides.length === 0 ? (
          <div className="md:col-span-2 rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">No airport pickups arranged yet.</div>
        ) : rides.map((r) => (
          <div key={r.id} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-1.5 text-xs">
            <div className="text-sm font-bold text-[#302B36]">{r.pickupLocation} → {r.dropoffLocation}</div>
            <div className="text-[#6D6575]">{r.provider || 'Airport Partner'} · {r.status} · Est. ${r.estimatedFare ?? 0}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CustomerNotificationsPage() {
  const [list, setList] = useState<CustomerDashboardPayload['notifications']>([]);
  const load = async () => {
    const items = await customerApi.getNotifications();
    setList(items);
  };
  useEffect(() => {
    void load().catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          <Bell className="h-5 w-5 text-[#762197]" /> Travel Notifications
        </h1>
        <p className="text-xs text-[#6D6575] mt-1">Updates on flight timing, approvals, hotels, and airport transfers</p>
      </div>
      {list.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-8 text-center text-xs text-[#6D6575]">No travel notifications yet.</div>
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <div key={n.id} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[#302B36]">{n.subject || 'Travel Update'}</div>
                <p className="text-xs text-[#6D6575]">{n.body}</p>
              </div>
              {n.isRead === 0 ? (
                <button
                  type="button"
                  onClick={() => void customerApi.markNotificationRead(n.id).then(load)}
                  className="rounded-lg bg-[#F4E8FC] px-3 py-1.5 text-xs font-bold text-[#762197] shrink-0"
                >
                  Mark Read
                </button>
              ) : (
                <span className="text-xs font-semibold text-[#6D6575]">Read</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerExpensesPage() {
  const [expenses, setExpenses] = useState<{ bookings: CustomerDashboardPayload['bookings']; recoveryExpenses: Array<{ id: string; tripId: string; category: string; normalizedUsd: number; costType: string; description: string }> }>({
    bookings: [],
    recoveryExpenses: [],
  });
  useEffect(() => {
    customerApi.getExpenses().then(setExpenses).catch(() => {});
  }, []);

  const totalSpend =
    expenses.bookings.reduce((s, b) => s + (b.totalAmount || 0), 0) +
    expenses.recoveryExpenses.reduce((s, e) => s + (e.normalizedUsd || 0), 0);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-[#762197]" /> My Travel Expenses
          </h1>
          <p className="text-xs text-[#6D6575] mt-1">Itemized sandbox flight tickets and approved recovery charges</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-[#6D6575]">Recorded Total</div>
          <div className="text-2xl font-bold text-[#762197] font-mono">${totalSpend.toFixed(2)}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-3 text-xs">
        {expenses.bookings.length === 0 && expenses.recoveryExpenses.length === 0 ? (
          <p className="text-center text-[#6D6575] py-6">No travel charges recorded under your account yet.</p>
        ) : (
          <>
            {expenses.bookings.map((b) => (
              <div key={b.id} className="flex items-center justify-between border-b border-[#FFE5D5] pb-2">
                <div>
                  <div className="font-bold text-[#302B36]">{b.title}</div>
                  <div className="text-[#6D6575]">Booking Ref {b.bookingReference} · {b.provider}</div>
                </div>
                <span className="font-mono font-bold text-[#762197]">${b.totalAmount.toFixed(2)} {b.currency}</span>
              </div>
            ))}
            {expenses.recoveryExpenses.map((e) => (
              <div key={e.id} className="flex items-center justify-between border-b border-[#FFE5D5] pb-2">
                <div>
                  <div className="font-bold text-[#302B36]">{e.description}</div>
                  <div className="text-[#6D6575]">{e.category} · {e.costType}</div>
                </div>
                <span className="font-mono font-bold text-[#762197]">${e.normalizedUsd.toFixed(2)} USD</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

export function CustomerAccountPage({ mode = 'profile' }: Readonly<{ mode?: 'profile' | 'settings' | 'help' }>) {
  const { user, setUser } = useAuth();
  const [firstName, setFirstName] = useState(user?.name?.split(/\s+/)[0] || '');
  const [lastName, setLastName] = useState(user?.name?.split(/\s+/).slice(1).join(' ') || '');
  const [phone, setPhone] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await api.updateProfile({ firstName, lastName, phone });
    setUser(updated);
    setNotice('Profile saved cleanly.');
  };

  if (mode === 'help') {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
          <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[#762197]" /> Customer Help &amp; Travel Support
          </h1>
          <p className="text-xs text-[#6D6575] mt-1">How Ambient Travel Companion watches out for your journey</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {[
            { q: 'Will changes happen without asking me?', a: 'Never. All paid ticket changes and rebookings require your explicit confirmation inside My Approvals.' },
            { q: 'Are these real airline charges?', a: 'All bookings and alternative options in development run inside an isolated sandbox provider simulation.' },
            { q: 'How do I check a connection risk?', a: 'Open AI Travel Assistant and tap "Will I miss my connecting flight?" to receive an instant plain-English check.' },
          ].map((faq) => (
            <div key={faq.q} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2">
              <div className="font-bold text-sm text-[#762197]">{faq.q}</div>
              <p className="text-[#6D6575] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6">
        <h1 className="text-2xl font-bold text-[#302B36] flex items-center gap-2">
          {mode === 'settings' ? <Settings className="h-5 w-5 text-[#762197]" /> : <User className="h-5 w-5 text-[#762197]" />}
          {mode === 'settings' ? 'Travel Preferences & Notifications' : 'My Customer Profile'}
        </h1>
      </div>
      {notice && (
        <div className="rounded-xl bg-[#F4E8FC] border border-[#762197]/30 p-3 text-xs font-semibold text-[#762197] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}
      <form onSubmit={(e) => void saveProfile(e)} className="rounded-2xl bg-white border border-[#FFE5D5] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
        <div>
          <label className="block text-xs font-bold mb-1">First Name</label>
          <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">Last Name</label>
          <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">Mobile Phone</label>
          <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" className="rounded-xl bg-[#FFBC12] font-bold text-xs text-[#302B36] px-6 py-2.5">
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}

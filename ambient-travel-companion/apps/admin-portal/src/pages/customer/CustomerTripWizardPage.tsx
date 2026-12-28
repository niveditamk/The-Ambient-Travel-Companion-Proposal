import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Hotel, Briefcase, Car, Plane, PlusCircle, Search, Ticket } from 'lucide-react';
import { customerApi, type ApiTrip } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

const WIZARD_STEPS = [
  'Route',
  'Dates',
  'Passenger',
  'Search Flights',
  'Select Flight',
  'Hotel',
  'Meetings',
  'Transfer',
  'Review',
  'Confirm',
];

export function CustomerTripWizardPage({ defaultTab = 'trips' }: Readonly<{ defaultTab?: 'trips' | 'wizard' | 'history' }>) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'trips' | 'wizard' | 'history'>(defaultTab);
  const [step, setStep] = useState(1);
  const [trips, setTrips] = useState<ApiTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [flightOffers, setFlightOffers] = useState<
    Array<{ id: string; provider: string; title: string; price: number; currency: string; origin: string | null; destination: string | null }>
  >([]);

  const [form, setForm] = useState({
    title: '',
    departureAirport: 'MAA',
    arrivalAirport: 'DEL',
    startDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    passengerName: user?.name || '',
    flightNumber: 'AI 539',
    airline: 'Air India',
    existingBookingReference: '',
    ticketAmount: 195,
    hotelName: '',
    hotelRoom: 'Deluxe King',
    meetingTitle: '',
    meetingLocation: '',
    pickupLocation: '',
    dropoffLocation: '',
    addHotel: false,
    addMeeting: false,
    addRide: false,
  });

  const loadTrips = async () => {
    setLoading(true);
    try {
      const list = await customerApi.getTrips();
      setTrips(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your trips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTrips();
  }, []);

  const searchSandboxFlights = async () => {
    try {
      const res = await customerApi.searchFlights(form.departureAirport, form.arrivalAirport);
      setFlightOffers(res.results);
    } catch {
      setFlightOffers([]);
    }
  };

  const handleConfirmTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const tripTitle = form.title.trim() || `${form.departureAirport} to ${form.arrivalAirport} Journey`;
      const res = await customerApi.createTrip({
        title: tripTitle,
        departureAirport: form.departureAirport,
        arrivalAirport: form.arrivalAirport,
        startDate: form.startDate,
        endDate: form.endDate,
        passengerName: form.passengerName || user?.name || 'Customer',
        flightNumber: form.flightNumber,
        airline: form.airline,
        existingBookingReference: form.existingBookingReference || undefined,
        ticketAmount: Number(form.ticketAmount) || 0,
        hotel: form.addHotel && form.hotelName.trim() ? { hotelName: form.hotelName.trim(), roomType: form.hotelRoom } : undefined,
        meeting: form.addMeeting && form.meetingTitle.trim() ? { title: form.meetingTitle.trim(), location: form.meetingLocation || undefined } : undefined,
        ride:
          form.addRide && form.pickupLocation.trim() && form.dropoffLocation.trim()
            ? { type: 'RIDE_HAILING', pickupLocation: form.pickupLocation.trim(), dropoffLocation: form.dropoffLocation.trim() }
            : undefined,
      });
      setNotice(`Itinerary saved (${res.trip.id}) · Booking Ref ${res.booking.bookingReference}`);
      setTab('trips');
      setStep(1);
      await loadTrips();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your trip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#762197]">Personal Journeys &amp; Booking Builder</span>
          <h1 className="text-2xl font-bold text-[#302B36]">My Trips &amp; Itineraries</h1>
          <p className="text-xs text-[#6D6575] mt-1">
            Plan a complete trip in 10 guided steps or register an existing airline booking reference
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('trips')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === 'trips' ? 'bg-[#762197] text-white' : 'bg-[#FFF9F1] border border-[#FFE5D5] text-[#302B36]'
            }`}
          >
            Upcoming Trips ({trips.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('wizard')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
              tab === 'wizard' ? 'bg-[#FFBC12] text-[#302B36]' : 'bg-[#FFBC12]/80 text-[#302B36]'
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" /> Plan / Add Booking
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === 'history' ? 'bg-[#762197] text-white' : 'bg-[#FFF9F1] border border-[#FFE5D5] text-[#302B36]'
            }`}
          >
            Travel History
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#F4E8FC] border border-[#762197]/30 p-3.5 text-xs font-semibold text-[#762197] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#FFE5D5] border border-[#762197]/30 p-3.5 text-xs font-semibold text-[#302B36]">
          {error}
        </div>
      )}

      {tab === 'wizard' ? (
        <div className="rounded-3xl bg-white border border-[#FFE5D5] p-6 space-y-6">
          {/* 10-step visual progress bar */}
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {WIZARD_STEPS.map((label, idx) => {
              const sNum = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(sNum)}
                  className={`rounded-lg px-2 py-2 text-[10px] font-bold text-center transition-colors ${
                    step === sNum
                      ? 'bg-[#762197] text-white'
                      : step > sNum
                        ? 'bg-[#FFE5D5] text-[#302B36]'
                        : 'bg-[#FFF9F1] text-[#6D6575]'
                  }`}
                >
                  {sNum}. {label}
                </button>
              );
            })}
          </div>

          <form onSubmit={(e) => void handleConfirmTrip(e)} className="space-y-5">
            {step === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Trip Name</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Delhi Leadership Visit"
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Departure Airport Code</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={form.departureAirport}
                    onChange={(e) => setForm({ ...form, departureAirport: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Destination Airport Code</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={form.arrivalAirport}
                    onChange={(e) => setForm({ ...form, arrivalAirport: e.target.value.toUpperCase() })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Departure Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Return / End Date</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Passenger Full Name</label>
                  <input
                    type="text"
                    value={form.passengerName}
                    onChange={(e) => setForm({ ...form, passengerName: e.target.value })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Existing PNR / Booking Reference (Optional)</label>
                  <input
                    type="text"
                    value={form.existingBookingReference}
                    onChange={(e) => setForm({ ...form, existingBookingReference: e.target.value.toUpperCase() })}
                    placeholder="e.g. AI90K7"
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#302B36]">
                    Sandbox Availability Search ({form.departureAirport} → {form.arrivalAirport})
                  </span>
                  <button
                    type="button"
                    onClick={() => void searchSandboxFlights()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4E8FC] text-[#762197] font-bold text-xs px-4 py-2"
                  >
                    <Search className="h-3.5 w-3.5" /> Search Sandbox Flights
                  </button>
                </div>
                {flightOffers.length === 0 ? (
                  <p className="text-xs text-[#6D6575]">
                    Click Search Sandbox Flights or continue to Step 5 to enter an existing ticket.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {flightOffers.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, airline: o.provider, flightNumber: o.title.split(' ')[0] || 'ATC 201', ticketAmount: o.price });
                          setStep(5);
                        }}
                        className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] p-4 text-left hover:border-[#762197]"
                      >
                        <div className="font-bold text-sm text-[#302B36]">{o.title}</div>
                        <div className="text-xs text-[#6D6575]">{o.provider} · ${o.price} {o.currency} (Sandbox)</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === 5 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Flight Number</label>
                  <input
                    type="text"
                    required
                    value={form.flightNumber}
                    onChange={(e) => setForm({ ...form, flightNumber: e.target.value })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Airline</label>
                  <input
                    type="text"
                    value={form.airline}
                    onChange={(e) => setForm({ ...form, airline: e.target.value })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Estimated Ticket Fare (USD Sandbox)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.ticketAmount}
                    onChange={(e) => setForm({ ...form, ticketAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#302B36]">
                  <input type="checkbox" checked={form.addHotel} onChange={(e) => setForm({ ...form, addHotel: e.target.checked })} />
                  Include Hotel Reservation (Syncs late check-in automatically)
                </label>
                {form.addHotel && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Hotel Name"
                      value={form.hotelName}
                      onChange={(e) => setForm({ ...form, hotelName: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Room Category"
                      value={form.hotelRoom}
                      onChange={(e) => setForm({ ...form, hotelRoom: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {step === 7 && (
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#302B36]">
                  <input type="checkbox" checked={form.addMeeting} onChange={(e) => setForm({ ...form, addMeeting: e.target.checked })} />
                  Protect an Upcoming Meeting or Appointment
                </label>
                {form.addMeeting && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Meeting Title"
                      value={form.meetingTitle}
                      onChange={(e) => setForm({ ...form, meetingTitle: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Location / Office"
                      value={form.meetingLocation}
                      onChange={(e) => setForm({ ...form, meetingLocation: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {step === 8 && (
              <div className="space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#302B36]">
                  <input type="checkbox" checked={form.addRide} onChange={(e) => setForm({ ...form, addRide: e.target.checked })} />
                  Add Airport Pickup / Ground Transfer
                </label>
                {form.addRide && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Pickup Terminal"
                      value={form.pickupLocation}
                      onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Drop-off Address / Hotel"
                      value={form.dropoffLocation}
                      onChange={(e) => setForm({ ...form, dropoffLocation: e.target.value })}
                      className="rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {step >= 9 && (
              <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-5 space-y-2 text-xs">
                <div className="font-bold text-sm text-[#762197]">Itinerary Review (Sandbox Environment)</div>
                <div>Route: <strong>{form.departureAirport} → {form.arrivalAirport}</strong> · {form.airline} {form.flightNumber}</div>
                <div>Dates: {form.startDate} to {form.endDate} · Passenger: {form.passengerName || user?.name}</div>
                <div>Optional Extras: {form.addHotel ? `Hotel (${form.hotelName}) ` : ''}{form.addMeeting ? `Meeting (${form.meetingTitle}) ` : ''}{form.addRide ? `Transfer (${form.pickupLocation})` : ''}</div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-[#FFE5D5]">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="rounded-xl border border-[#FFE5D5] px-4 py-2 text-xs font-bold text-[#302B36] disabled:opacity-40"
              >
                Previous Step
              </button>
              {step < 10 ? (
                <button
                  key="wizard-next-btn"
                  type="button"
                  onClick={() => setStep((s) => Math.min(10, s + 1))}
                  className="rounded-xl bg-[#FFBC12] px-5 py-2 text-xs font-bold text-[#302B36]"
                >
                  Next Step →
                </button>
              ) : (
                <button
                  key="wizard-submit-btn"
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#762197] text-white font-bold text-xs px-6 py-2.5 disabled:opacity-50"
                >
                  {submitting ? 'Saving Itinerary…' : 'Confirm & Save Itinerary'}
                </button>
              )}
            </div>
          </form>
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-sm text-[#6D6575]">Loading your trips…</div>
      ) : trips.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#FFE5D5] p-10 text-center space-y-4">
          <img
            src="/images/customer-sunset-horizon.jpg"
            alt="Sunset airport terminal departure gate"
            className="mx-auto h-40 w-full max-w-md object-cover rounded-2xl"
          />
          <h2 className="text-lg font-bold text-[#302B36]">No Trips Registered Yet</h2>
          <p className="text-xs text-[#6D6575] max-w-md mx-auto">
            Your personal travel companion does not show sample trips. Start the 10-step wizard to save your journey.
          </p>
          <button
            type="button"
            onClick={() => setTab('wizard')}
            className="rounded-xl bg-[#FFBC12] text-[#302B36] font-bold text-xs px-5 py-2.5"
          >
            Create Your First Trip
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {trips.map((trip) => {
            const firstLeg = trip.flightLegs?.[0];
            return (
              <div key={trip.id} className="rounded-3xl bg-white border border-[#FFE5D5] overflow-hidden shadow-xs">
                <div className="bg-[#F4E8FC] px-5 py-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#762197] flex items-center gap-1.5">
                    <Plane className="h-3.5 w-3.5" /> {trip.title}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#762197]">{trip.status}</span>
                </div>
                <div className="p-5 space-y-4">
                  {firstLeg && (
                    <div className="flex items-center justify-between border-b border-dashed border-[#FFE5D5] pb-4">
                      <div>
                        <div className="text-xl font-bold font-mono text-[#302B36]">{firstLeg.departureAirport}</div>
                        <div className="text-[11px] text-[#6D6575]">{firstLeg.airline} · {firstLeg.flightNumber}</div>
                      </div>
                      <Plane className="h-4 w-4 text-[#762197]" />
                      <div className="text-right">
                        <div className="text-xl font-bold font-mono text-[#302B36]">{firstLeg.arrivalAirport}</div>
                        <div className="text-[11px] text-[#6D6575]">{firstLeg.status}</div>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-[#6D6575]">
                    <div className="flex items-center gap-1"><Hotel className="h-3.5 w-3.5 text-[#762197]" /> {trip.hotelReservations?.length ?? 0} Hotel</div>
                    <div className="flex items-center gap-1"><Briefcase className="h-3.5 w-3.5 text-[#762197]" /> {trip.meetings?.length ?? 0} Meetings</div>
                    <div className="flex items-center gap-1"><Car className="h-3.5 w-3.5 text-[#762197]" /> {trip.transportation?.length ?? 0} Transfers</div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#6D6575]">
                    <Calendar className="h-3.5 w-3.5 text-[#762197]" />
                    <span>Trip Ref: <strong className="font-mono text-[#302B36]">{trip.id}</strong></span>
                    <Ticket className="h-3.5 w-3.5 ml-auto text-[#762197]" />
                    <span>Protected</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

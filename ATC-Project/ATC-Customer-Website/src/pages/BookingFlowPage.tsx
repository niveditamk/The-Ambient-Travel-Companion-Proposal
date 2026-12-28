import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Car,
  Check,
  Hotel,
  Plane,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { customerPortalApi, type FlightOffer } from '../services/api';
import { useCustomerAuth } from '../contexts/AuthContext';

const STEPS = [
  '1. Route & Dates',
  '2. Offers (Sandbox)',
  '3. Select Flight',
  '4. Passenger',
  '5. Hotel & Meetings',
  '6. Airport Transfer',
  '7. Review Itinerary',
  '8. Confirm & Verify',
];

export function BookingFlowPage() {
  const [searchParams] = useSearchParams();
  const { user } = useCustomerAuth();

  const [step, setStep] = useState(0);
  const [tripType, setTripType] = useState(searchParams.get('tripType') || 'ONE_WAY');
  const [origin, setOrigin] = useState(searchParams.get('origin') || 'MAA');
  const [destination, setDestination] = useState(searchParams.get('destination') || 'DEL');
  const [departureDate, setDepartureDate] = useState(
    searchParams.get('departureDate') || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  );
  const [returnDate, setReturnDate] = useState(searchParams.get('returnDate') || '');
  const [passengers, setPassengers] = useState(Number(searchParams.get('passengers') || '1'));
  const [cabinClass, setCabinClass] = useState(searchParams.get('cabin') || 'ECONOMY');

  const [offers, setOffers] = useState<FlightOffer[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<FlightOffer | null>(null);
  const [searching, setSearching] = useState(false);

  // Step 4: Passenger
  const [passengerName, setPassengerName] = useState(user?.name || '');
  const [passengerEmail, setPassengerEmail] = useState(user?.email || '');
  const [passengerPhone, setPassengerPhone] = useState(user?.phone || '');
  const [passportNote, setPassportNote] = useState('');

  // Step 5: Optional Hotel & Meeting
  const [addHotel, setAddHotel] = useState(false);
  const [hotelName, setHotelName] = useState('');
  const [addMeeting, setAddMeeting] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');

  // Step 6: Optional Airport Transfer
  const [addRide, setAddRide] = useState(false);
  const [rideDropoff, setRideDropoff] = useState('');

  // Step 7/8: Confirmation
  const [confirmSandboxAck, setConfirmSandboxAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    bookingReference: string;
    title: string;
    provider: string;
    totalAmount: number;
    currency: string;
    tripId: string;
  } | null>(null);

  useEffect(() => {
    if (searchParams.get('origin') || searchParams.get('destination')) {
      void runSearch();
    }
  }, []);

  const runSearch = async () => {
    setSearching(true);
    setError(null);
    try {
      const res = await customerPortalApi.publicSearchFlights({
        origin: origin.trim().toUpperCase(),
        destination: destination.trim().toUpperCase(),
        departureDate,
        cabin: cabinClass,
        tripType,
      });
      setOffers(res.results);
      if (res.results.length > 0 && !selectedOffer) {
        setSelectedOffer(res.results[0]!);
      }
      if (step < 1) setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch sandbox flight offers.');
    } finally {
      setSearching(false);
    }
  };

  const handleConfirmSandboxBooking = async () => {
    if (!selectedOffer) {
      setError('Select an available flight offer before confirming.');
      return;
    }
    if (!confirmSandboxAck) {
      setError('Please confirm sandbox booking authorization before submitting.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await customerPortalApi.bookFlightSandbox({
        offerId: selectedOffer.id,
        title: `${selectedOffer.origin} -> ${selectedOffer.destination} (${selectedOffer.flightNumber})`,
        tripType: (['ONE_WAY', 'ROUND_TRIP', 'MULTI_CITY'].includes(tripType) ? tripType : 'ONE_WAY'),
        departureAirport: selectedOffer.origin,
        arrivalAirport: selectedOffer.destination,
        flightNumber: selectedOffer.flightNumber,
        airline: selectedOffer.airline,
        departureTime: selectedOffer.departureTime,
        arrivalTime: selectedOffer.arrivalTime,
        cabinClass,
        passengersCount: passengers,
        passengerName: passengerName.trim() || user?.name || 'Traveller',
        passengerEmail: passengerEmail.trim() || user?.email || undefined,
        passengerPhone: passengerPhone.trim() || undefined,
        price: selectedOffer.price,
        currency: selectedOffer.currency,
        confirmedApproval: true,
      });
      const createdTripId = res.trip.id;
      const depMs = new Date(selectedOffer.departureTime).getTime() || Date.now() + 86_400_000;
      const arrMs = new Date(selectedOffer.arrivalTime).getTime() || depMs + 7_200_000;
      if (addHotel && hotelName.trim()) {
        await customerPortalApi.createHotel({
          tripId: createdTripId,
          hotelName: hotelName.trim(),
          checkIn: new Date(arrMs).toISOString(),
          checkOut: new Date(arrMs + 86_400_000).toISOString(),
        });
      }
      if (addMeeting && meetingTitle.trim()) {
        await customerPortalApi.createMeeting({
          tripId: createdTripId,
          title: meetingTitle.trim(),
          location: meetingLocation.trim() || undefined,
          scheduledStart: new Date(arrMs + 7_200_000).toISOString(),
          scheduledEnd: new Date(arrMs + 10_800_000).toISOString(),
        });
      }
      if (addRide && rideDropoff.trim()) {
        await customerPortalApi.createRide({
          tripId: createdTripId,
          pickupLocation: `${selectedOffer.destination} Arrival Terminal`,
          dropoffLocation: rideDropoff.trim(),
          scheduledPickup: new Date(arrMs + 1_800_000).toISOString(),
        });
      }
      setConfirmed({
        bookingReference: res.booking.bookingReference,
        title: res.booking.title,
        provider: res.booking.provider,
        totalAmount: res.booking.totalAmount,
        currency: res.booking.currency,
        tripId: res.trip.id,
      });
      setStep(7);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sandbox booking verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197]">
            <ShieldCheck className="h-3.5 w-3.5" /> Duffel Test Mode · Verified Sandbox Provider Workflow
          </span>
          <h1 className="text-2xl font-bold text-[#302B36] mt-2">Search Flights &amp; Build Complete Itinerary</h1>
          <p className="text-xs text-[#6B6275] mt-1">
            Live sandbox availability checks, passenger details, optional hotels/meetings/transfers, and provider readback verification.
          </p>
        </div>
        <img
          src="/images/customer-sunrise-flight.jpg"
          alt="Aircraft ascending into sunrise"
          className="h-24 w-44 rounded-2xl object-cover border border-[#FFE5D5] shrink-0"
        />
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx < 7 && !confirmed && setStep(idx)}
            className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold text-left transition-colors ${
              idx === step
                ? 'border-[#FFBC12] bg-[#FFF9F1] text-[#302B36]'
                : idx < step || confirmed
                  ? 'border-[#762197]/30 bg-[#F4E8FC]/60 text-[#762197]'
                  : 'border-[#FFE5D5] bg-white text-[#6B6275]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#762197]/40 bg-[#FFE5D5] p-4 text-xs font-semibold text-[#302B36]">
          {error}
        </div>
      )}

      {step === 7 && confirmed ? (
        <div className="rounded-3xl border border-[#FFBC12] bg-white p-8 space-y-5 shadow-xs">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">
            <Check className="h-4 w-4" /> Provider Readback Verified ({confirmed.provider})
          </div>
          <h2 className="text-2xl font-bold text-[#302B36]">Booking Confirmed in Sandbox Mode</h2>
          <div className="grid sm:grid-cols-3 gap-4 rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 text-xs">
            <div>
              <div className="text-[#6B6275]">Sandbox Reference</div>
              <div className="text-base font-bold font-mono text-[#762197] mt-0.5">{confirmed.bookingReference}</div>
            </div>
            <div>
              <div className="text-[#6B6275]">Itinerary</div>
              <div className="text-sm font-bold text-[#302B36] mt-0.5">{confirmed.title}</div>
            </div>
            <div>
              <div className="text-[#6B6275]">Recorded Sandbox Total</div>
              <div className="text-base font-bold text-[#302B36] mt-0.5">
                {confirmed.currency} {confirmed.totalAmount.toFixed(2)}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#6B6275]">
            Note: All fares and booking confirmations shown in this environment are Duffel test-mode / Sandbox records for testing. No real payment was charged.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={`/trips/${confirmed.tripId}`} className="rounded-xl bg-[#FFBC12] px-5 py-2.5 text-xs font-bold text-[#302B36]">
              View Trip Itinerary
            </Link>
            <Link to="/bookings" className="rounded-xl bg-[#762197] px-5 py-2.5 text-xs font-bold text-white">
              Manage Bookings
            </Link>
            <Link to="/dashboard" className="rounded-xl border border-[#FFE5D5] px-5 py-2.5 text-xs font-bold text-[#302B36]">
              Return to Dashboard
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-6">
          {/* Search Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label htmlFor="bk-type" className="block text-[11px] font-bold mb-1">Trip Type</label>
              <select
                id="bk-type"
                value={tripType}
                onChange={(e) => setTripType(e.target.value)}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs font-semibold"
              >
                <option value="ONE_WAY">One Way</option>
                <option value="ROUND_TRIP">Round Trip</option>
                <option value="MULTI_CITY">Multi-City</option>
              </select>
            </div>
            <div>
              <label htmlFor="bk-orig" className="block text-[11px] font-bold mb-1">From (IATA)</label>
              <input
                id="bk-orig"
                value={origin}
                onChange={(e) => setOrigin(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs font-semibold uppercase"
              />
            </div>
            <div>
              <label htmlFor="bk-dest" className="block text-[11px] font-bold mb-1">To (IATA)</label>
              <input
                id="bk-dest"
                value={destination}
                onChange={(e) => setDestination(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs font-semibold uppercase"
              />
            </div>
            <div>
              <label htmlFor="bk-date" className="block text-[11px] font-bold mb-1">Departure Date</label>
              <input
                id="bk-date"
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs font-semibold"
              />
            </div>
            {tripType === 'ROUND_TRIP' && (
              <div>
                <label htmlFor="bk-ret" className="block text-[11px] font-bold mb-1">Return Date</label>
                <input
                  id="bk-ret"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs font-semibold"
                />
              </div>
            )}
            <div>
              <label htmlFor="bk-cabin" className="block text-[11px] font-bold mb-1">Cabin &amp; Pax</label>
              <div className="flex gap-1.5">
                <select
                  id="bk-cabin"
                  value={cabinClass}
                  onChange={(e) => setCabinClass(e.target.value)}
                  className="flex-1 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-2 text-xs font-semibold"
                >
                  <option value="ECONOMY">Economy</option>
                  <option value="PREMIUM_ECONOMY">Premium</option>
                  <option value="BUSINESS">Business</option>
                </select>
                <input
                  aria-label="Passengers"
                  type="number"
                  min={1}
                  max={6}
                  value={passengers}
                  onChange={(e) => setPassengers(Number(e.target.value) || 1)}
                  className="w-14 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-2 text-xs font-semibold text-center"
                />
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => void runSearch()}
                disabled={searching}
                className="w-full rounded-xl bg-[#FFBC12] hover:bg-[#e5a607] px-4 py-2 text-xs font-bold text-[#302B36] disabled:opacity-60"
              >
                {searching ? 'Searching...' : 'Search Offers'}
              </button>
            </div>
          </div>

          {/* Step 1-2: Available Offers */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#302B36]">
                Available Sandbox Flight Offers ({offers.length})
              </h2>
              <span className="text-[11px] text-[#762197] font-semibold">Live inventory verification required before ticket issue</span>
            </div>

            {offers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#FFE5D5] bg-[#FFF9F1] p-6 text-center text-xs text-[#6B6275]">
                Enter your route above and click Search Offers to query sandbox flight inventory.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {offers.map((offer) => {
                  const chosen = selectedOffer?.id === offer.id;
                  return (
                    <div
                      key={offer.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        chosen ? 'border-[#762197] bg-[#F4E8FC]/55' : 'border-[#FFE5D5] bg-[#FFF9F1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-sm text-[#302B36] flex items-center gap-2">
                          <Plane className="h-4 w-4 text-[#762197]" />
                          {offer.airline} · {offer.flightNumber}
                        </div>
                        <span className="rounded-full bg-[#FFE5D5] px-2.5 py-0.5 text-[10px] font-bold text-[#302B36]">
                          {offer.source}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-[#302B36]">
                        <span>{offer.origin} → {offer.destination}</span>
                        <span>{offer.durationMinutes} min · {offer.stops === 0 ? 'Non-stop' : `${offer.stops} stop`}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#6B6275]">
                        {new Date(offer.departureTime).toLocaleString()} → {new Date(offer.arrivalTime).toLocaleTimeString()} · {offer.baggage}
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="text-base font-bold text-[#762197]">
                          {offer.currency} {offer.price.toFixed(0)} <span className="text-[11px] font-normal text-[#6B6275]">/ pax (sandbox)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOffer(offer);
                            setStep(3);
                          }}
                          className={`rounded-xl px-4 py-1.5 text-xs font-bold ${
                            chosen ? 'bg-[#762197] text-white' : 'bg-[#FFBC12] text-[#302B36]'
                          }`}
                        >
                          {chosen ? 'Selected' : 'Select Flight'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 3-6: Passenger + Add-ons + Review */}
          {selectedOffer && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[#FFE5D5]">
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#302B36] flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#762197]" /> Traveller &amp; Itinerary Add-ons
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pax-name" className="block text-[11px] font-bold mb-1">Passenger Full Name</label>
                    <input
                      id="pax-name"
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                      className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="pax-email" className="block text-[11px] font-bold mb-1">Contact Email</label>
                    <input
                      id="pax-email"
                      value={passengerEmail}
                      onChange={(e) => setPassengerEmail(e.target.value)}
                      className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="pax-phone" className="block text-[11px] font-bold mb-1">Mobile Number</label>
                    <input
                      id="pax-phone"
                      value={passengerPhone}
                      onChange={(e) => setPassengerPhone(e.target.value)}
                      placeholder="+91 98400 00000"
                      className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="pax-note" className="block text-[11px] font-bold mb-1">Frequent Flyer / Notes</label>
                    <input
                      id="pax-note"
                      value={passportNote}
                      onChange={(e) => setPassportNote(e.target.value)}
                      placeholder="Window seat preference"
                      className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Hotel, Meeting & Ride optional builders */}
                <div className="space-y-2 rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 text-xs">
                  <label className="flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={addHotel} onChange={(e) => setAddHotel(e.target.checked)} className="accent-[#762197]" />
                    <Hotel className="h-3.5 w-3.5 text-[#762197]" /> Link Hotel Reservation
                  </label>
                  {addHotel && (
                    <input
                      value={hotelName}
                      onChange={(e) => setHotelName(e.target.value)}
                      placeholder="Hotel Name (e.g. Taj Palace Delhi)"
                      className="w-full rounded-xl border border-[#FFE5D5] bg-white px-3 py-2 text-xs"
                    />
                  )}

                  <label className="flex items-center gap-2 font-bold pt-1">
                    <input type="checkbox" checked={addMeeting} onChange={(e) => setAddMeeting(e.target.checked)} className="accent-[#762197]" />
                    <Calendar className="h-3.5 w-3.5 text-[#762197]" /> Add Critical Arrival Meeting
                  </label>
                  {addMeeting && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input
                        value={meetingTitle}
                        onChange={(e) => setMeetingTitle(e.target.value)}
                        placeholder="Meeting title"
                        className="w-full rounded-xl border border-[#FFE5D5] bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={meetingLocation}
                        onChange={(e) => setMeetingLocation(e.target.value)}
                        placeholder="Location / Office"
                        className="w-full rounded-xl border border-[#FFE5D5] bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-2 font-bold pt-1">
                    <input type="checkbox" checked={addRide} onChange={(e) => setAddRide(e.target.checked)} className="accent-[#762197]" />
                    <Car className="h-3.5 w-3.5 text-[#762197]" /> Arrange Airport Transfer
                  </label>
                  {addRide && (
                    <input
                      value={rideDropoff}
                      onChange={(e) => setRideDropoff(e.target.value)}
                      placeholder="Dropoff destination address"
                      className="w-full rounded-xl border border-[#FFE5D5] bg-white px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Review & Authorize */}
              <div className="rounded-2xl border border-[#FFE5D5] bg-[#FFF9F1] p-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#302B36] flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#762197]" /> Step 7: Review Selected Itinerary
                    </h3>
                    <span className="rounded-full bg-[#F4E8FC] px-2.5 py-0.5 text-[10px] font-bold text-[#762197]">
                      {selectedOffer.flightNumber}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white border border-[#FFE5D5] p-3.5 text-xs space-y-1.5">
                    <div className="font-bold text-[#302B36]">
                      {selectedOffer.origin} ····· ✈ ····· {selectedOffer.destination}
                    </div>
                    <div className="text-[#6B6275]">
                      {selectedOffer.airline} · {cabinClass} · {passengers} traveller(s)
                    </div>
                    <div className="text-[#6B6275]">
                      Departure: {new Date(selectedOffer.departureTime).toLocaleString()}
                    </div>
                    <div className="pt-2 border-t border-[#FFE5D5] flex justify-between font-bold text-sm text-[#762197]">
                      <span>Sandbox Fare Total</span>
                      <span>{selectedOffer.currency} {(selectedOffer.price * passengers).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {!user ? (
                  <div className="rounded-xl bg-[#F4E8FC] p-4 text-xs space-y-2">
                    <p className="font-bold text-[#762197]">Sign in to save &amp; verify this booking under your customer account.</p>
                    <Link
                      to={`/login?redirect=${encodeURIComponent('/flights')}`}
                      className="inline-block rounded-xl bg-[#FFBC12] px-4 py-2 font-bold text-[#302B36]"
                    >
                      Login to Continue Booking
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="flex items-start gap-2 text-xs text-[#302B36]">
                      <input
                        type="checkbox"
                        checked={confirmSandboxAck}
                        onChange={(e) => setConfirmSandboxAck(e.target.checked)}
                        className="mt-0.5 accent-[#762197]"
                      />
                      <span>
                        I authorize ATC to create this trip and submit the booking in <strong>Duffel Test Mode (Sandbox)</strong> with provider readback verification.
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleConfirmSandboxBooking()}
                      disabled={submitting}
                      className="w-full rounded-xl bg-[#FFBC12] hover:bg-[#e5a607] py-3 text-sm font-bold text-[#302B36] disabled:opacity-60"
                    >
                      {submitting ? 'Verifying with Provider Sandbox...' : 'Confirm & Save Sandbox Booking'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

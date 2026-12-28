import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Calendar,
  Car,
  Compass,
  HelpCircle,
  Hotel,
  Plane,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { customerPortalApi, type FlightOffer } from '../services/api';

const POPULAR_ROUTES = [
  { origin: 'MAA', destination: 'DEL', label: 'Chennai to New Delhi', caption: 'Frequent domestic business corridor' },
  { origin: 'BOM', destination: 'DXB', label: 'Mumbai to Dubai', caption: 'International Gulf connector' },
  { origin: 'SFO', destination: 'JFK', label: 'San Francisco to New York', caption: 'Transcontinental flagship route' },
  { origin: 'BLR', destination: 'LHR', label: 'Bengaluru to London', caption: 'Long-haul multi-leg protection' },
];

const FAQS = [
  {
    q: 'How does Ambient Travel Companion detect delays early?',
    a: 'Our monitoring pipeline continuously tracks departure schedules, weather advisories, and connection buffers before disruptions impact downstream meetings or hotels.',
  },
  {
    q: 'Will tickets ever be purchased or changed without my consent?',
    a: 'No. Every financially consequential flight booking, cancellation, or paid transfer requires your explicit confirmation in your Approval Centre.',
  },
  {
    q: 'Are flights booked on this development portal real tickets?',
    a: 'Bookings use Duffel test mode and controlled sandbox inventory. Every sandbox transaction is explicitly labelled as non-billable test mode.',
  },
];

export function PublicHomePage() {
  const navigate = useNavigate();
  const [tripType, setTripType] = useState<'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY'>('ONE_WAY');
  const [origin, setOrigin] = useState('MAA');
  const [destination, setDestination] = useState('DEL');
  const [departureDate, setDepartureDate] = useState(
    new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  );
  const [returnDate, setReturnDate] = useState(
    new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
  );
  const [passengers, setPassengers] = useState(1);
  const [cabin, setCabin] = useState('Economy');
  const [searching, setSearching] = useState(false);
  const [offers, setOffers] = useState<FlightOffer[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setSearchError(null);
    try {
      const res = await customerPortalApi.publicSearchFlights({
        origin,
        destination,
        departureDate,
        cabin,
        tripType,
      });
      setOffers(res.results);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search flights right now.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-14 pb-12">
      {/* Full-Width Commercial Sunrise Hero Section */}
      <section className="relative overflow-hidden bg-white border-b border-[#FFE5D5]">
        <div className="max-w-[1380px] mx-auto grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-6 px-4 sm:px-8 py-12 sm:py-16 flex flex-col justify-center space-y-6">
            <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#F4E8FC] px-3.5 py-1 text-xs font-bold text-[#762197]">
              <Compass className="h-3.5 w-3.5" /> Ambient Travel Companion
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#302B36] leading-tight">
              Your Journey, Intelligently Managed
            </h1>
            <p className="text-sm sm:text-base text-[#6B6275] leading-relaxed max-w-xl">
              Predict travel disruptions, protect your commitments and discover smarter ways to reach your destination.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="#flight-search-panel"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFBC12] hover:bg-[#ECA806] text-[#302B36] font-bold text-xs px-5 py-3 shadow-xs transition-colors"
              >
                <Search className="h-4 w-4" /> Search Flights
              </a>
              <Link
                to="/bookings"
                className="inline-flex items-center gap-2 rounded-xl bg-[#F4E8FC] hover:bg-[#ead6fa] text-[#762197] font-bold text-xs px-5 py-3 transition-colors"
              >
                <Ticket className="h-4 w-4" /> Manage My Booking
              </Link>
              <Link
                to="/status"
                className="inline-flex items-center gap-2 rounded-xl border border-[#FFE5D5] bg-white hover:bg-[#FFF9F1] text-[#302B36] font-semibold text-xs px-5 py-3 transition-colors"
              >
                <Radio className="h-4 w-4 text-[#762197]" /> Track My Flight
              </Link>
            </div>
          </div>
          <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-[430px]">
            <img
              src="/images/customer-sunrise-flight.svg"
              alt="Passenger aircraft wing soaring smoothly above warm sunrise clouds"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Interactive Flight Search Panel */}
      <section id="flight-search-panel" className="max-w-[1380px] mx-auto px-4 sm:px-6 -mt-6 relative z-10">
        <div className="rounded-3xl bg-white border border-[#FFE5D5] shadow-md p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {([
                ['ONE_WAY', 'One Way'],
                ['ROUND_TRIP', 'Round Trip'],
                ['MULTI_CITY', 'Multi-City'],
              ] as const).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setTripType(code)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                    tripType === code
                      ? 'bg-[#762197] text-white'
                      : 'bg-[#FFF9F1] border border-[#FFE5D5] text-[#302B36]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-xs font-semibold text-[#762197]">Duffel Sandbox Inventory Search</span>
          </div>

          <form onSubmit={(e) => void handleSearch(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#6B6275] mb-1">From</label>
              <input
                type="text"
                maxLength={4}
                required
                value={origin}
                onChange={(e) => setOrigin(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-sm font-mono font-bold text-[#302B36]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6B6275] mb-1">To</label>
              <input
                type="text"
                maxLength={4}
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-sm font-mono font-bold text-[#302B36]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6B6275] mb-1">Departure</label>
              <input
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-xs font-medium text-[#302B36]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6B6275] mb-1">Return</label>
              <input
                type="date"
                disabled={tripType === 'ONE_WAY'}
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-xs font-medium text-[#302B36] disabled:opacity-45"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#6B6275] mb-1">Passengers &amp; Cabin</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={9}
                  value={passengers}
                  onChange={(e) => setPassengers(Number(e.target.value))}
                  className="w-16 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2.5 py-2.5 text-xs font-bold text-[#302B36]"
                />
                <select
                  value={cabin}
                  onChange={(e) => setCabin(e.target.value)}
                  className="flex-1 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-2.5 text-xs font-medium text-[#302B36]"
                >
                  <option>Economy</option>
                  <option>Premium Economy</option>
                  <option>Business</option>
                </select>
              </div>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={searching}
                className="w-full rounded-xl bg-[#FFBC12] hover:bg-[#ECA806] text-[#302B36] font-bold text-sm py-2.5 px-4 shadow-xs transition-colors"
              >
                {searching ? 'Searching…' : 'Search Flights'}
              </button>
            </div>
          </form>

          {searchError && <p className="text-xs font-semibold text-[#762197]">{searchError}</p>}

          {offers && (
            <div className="space-y-3 pt-4 border-t border-[#FFE5D5]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#302B36]">
                  Available Sandbox Offers ({offers.length})
                </span>
                <span className="rounded-full bg-[#FFE5D5] px-2.5 py-0.5 text-[11px] font-bold text-[#762197]">
                  Duffel Test Mode — No Real Charge
                </span>
              </div>
              {offers.length === 0 ? (
                <p className="text-xs text-[#6B6275]">No sandbox offers matched this corridor. Try SFO → JFK or MAA → DEL.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {offers.slice(0, 6).map((offer) => (
                    <div
                      key={offer.id}
                      className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-sm text-[#302B36]">
                          {offer.airline} · {offer.flightNumber}
                        </div>
                        <div className="font-mono text-[#762197] font-semibold">
                          {offer.origin} → {offer.destination} · {offer.cabinClass}
                        </div>
                        <div className="text-[#6B6275]">
                          {offer.stops === 0 ? 'Nonstop' : `${offer.stops} stop`} · {offer.baggage}
                        </div>
                      </div>
                      <div className="text-right space-y-1.5">
                        <div className="text-lg font-bold text-[#302B36] font-mono">
                          ${offer.price} <span className="text-[11px] font-sans">{offer.currency}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/book', { state: { selectedOffer: offer, passengers, tripType } })}
                          className="rounded-xl bg-[#FFBC12] hover:bg-[#ECA806] text-[#302B36] font-bold text-xs px-4 py-2"
                        >
                          Select Flight
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Popular Destinations */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 space-y-5">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#762197]">Explore Routes</span>
          <h2 className="text-2xl font-bold text-[#302B36]">Popular Corridors &amp; Smart Protection</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {POPULAR_ROUTES.map((r) => (
            <button
              key={`${r.origin}-${r.destination}`}
              type="button"
              onClick={() => {
                setOrigin(r.origin);
                setDestination(r.destination);
              }}
              className="rounded-2xl bg-white border border-[#FFE5D5] p-5 text-left hover:border-[#762197] transition-colors space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-mono font-bold text-[#762197]">
                <span>{r.origin} → {r.destination}</span>
                <Plane className="h-4 w-4" />
              </div>
              <div className="font-bold text-sm text-[#302B36]">{r.label}</div>
              <p className="text-xs text-[#6B6275]">{r.caption}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            icon: Sparkles,
            title: 'Intelligent Travel Assistance',
            desc: 'Plain-language answers on arrival likelihood, meeting feasibility, and rebooking choices.',
          },
          {
            icon: ShieldCheck,
            title: 'Flight Disruption Protection',
            desc: 'Continuous delay & connection monitoring with human-approved safeguards before changes execute.',
          },
          {
            icon: RefreshCw,
            title: 'Automated Itinerary Rescheduling',
            desc: 'Compare side-by-side alternative flights, time saved, and fare difference before confirming.',
          },
          {
            icon: Hotel,
            title: 'Hotel & Airport Transportation',
            desc: 'Automatic late check-in notifications and terminal pickup alignment when arrival times shift.',
          },
        ].map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="rounded-2xl bg-white border border-[#FFE5D5] p-6 space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[#F4E8FC] text-[#762197] flex items-center justify-center">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-sm text-[#302B36]">{f.title}</h3>
              <p className="text-xs text-[#6B6275] leading-relaxed">{f.desc}</p>
            </div>
          );
        })}
      </section>

      {/* How ATC Works + Photo Showcase */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-[#FFE5D5]">
          <img
            src="/images/customer-sunset-horizon.svg"
            alt="International airport departure concourse during warm sunset"
            className="w-full h-72 object-cover"
          />
        </div>
        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#FFE5D5] p-6 sm:p-8 space-y-4">
          <span className="text-xs font-bold text-[#762197]">How ATC Works</span>
          <h2 className="text-2xl font-bold text-[#302B36]">From Early Detection to Verified Rebooking</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1.5">
              <div className="font-bold text-[#762197] flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" /> 1. Register Itinerary</div>
              <p className="text-[#6B6275]">Book in Duffel test mode or register existing flights, hotels, and meetings.</p>
            </div>
            <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1.5">
              <div className="font-bold text-[#762197] flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5" /> 2. AI Evaluates Commitments</div>
              <p className="text-[#6B6275]">Agents check connecting flights, meetings, and available seats when delays happen.</p>
            </div>
            <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1.5">
              <div className="font-bold text-[#762197] flex items-center gap-1.5"><Car className="h-3.5 w-3.5" /> 3. You Approve Changes</div>
              <p className="text-[#6B6275]">Review cost &amp; time saved side by side and authorize verified recovery.</p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-[#302B36]">
          <HelpCircle className="h-5 w-5 text-[#762197]" /> Frequently Asked Questions
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {FAQS.map((faq) => (
            <div key={faq.q} className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2 text-xs">
              <div className="font-bold text-sm text-[#302B36]">{faq.q}</div>
              <p className="text-[#6B6275] leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

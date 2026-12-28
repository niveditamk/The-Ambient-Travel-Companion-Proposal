import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  CloudSun,
  Compass,
  Hotel,
  Plane,
  PlusCircle,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { customerApi, type CustomerDashboardPayload } from '../../services/api';

function formatCountdown(targetMs: number): string {
  const diffMin = Math.round((targetMs - Date.now()) / 60_000);
  if (diffMin <= 0) return 'Departing / Active';
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `In ${days}d ${hrs % 24}h`;
  }
  return hrs > 0 ? `In ${hrs}h ${mins}m` : `In ${mins}m`;
}

export function CustomerHomeDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<CustomerDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    customerApi
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load your journey overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-56 rounded-2xl bg-[#FFE5D5]/50 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 rounded-2xl bg-white border border-[#FFE5D5] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-[#FFE5D5] bg-white p-8 text-center space-y-3">
        <p className="text-sm font-medium text-[#302B36]">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-xl bg-[#FFBC12] px-5 py-2 text-xs font-bold text-[#302B36]"
        >
          Retry
        </button>
      </div>
    );
  }

  const firstName = data?.profile?.name?.split(/\s+/)[0] || 'Traveller';

  // Empty State — Zero fake bookings
  if (!data || data.emptyState || !data.upcomingTrip) {
    return (
      <div className="space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-[#FFE5D5] bg-white shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-8 sm:p-10 space-y-5 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#F4E8FC] px-3.5 py-1 text-xs font-semibold text-[#762197]">
                <Compass className="h-3.5 w-3.5" />
                Personal Airline Travel Companion
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#302B36] tracking-tight">
                Welcome aboard, {firstName}
              </h1>
              <p className="text-sm sm:text-base text-[#6D6575] leading-relaxed max-w-xl">
                Register your upcoming flight or plan a new multi-city journey. We automatically watch your flight schedule,
                check connecting flights, sync your hotel check-in, and ask for your approval before making any changes.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/customer/trips')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FFBC12] hover:bg-[#eab308] text-[#302B36] font-bold text-sm px-6 py-3 shadow-xs transition-colors"
                >
                  <PlusCircle className="h-4 w-4" />
                  Create Your First Trip
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/customer/bookings')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#762197]/30 bg-[#F4E8FC]/50 hover:bg-[#F4E8FC] text-[#762197] font-semibold text-sm px-5 py-3 transition-colors"
                >
                  <Ticket className="h-4 w-4" />
                  Add Existing Booking
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 relative min-h-[260px]">
              <img
                src="/images/customer-sunrise-flight.jpg"
                alt="Commercial passenger wing cruising above golden sunrise clouds"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#302B36]/40 via-transparent to-transparent" />
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: 'Plan a Trip', desc: 'Step-by-step flight, hotel, meeting & airport transfer builder', path: '/customer/trips', icon: PlusCircle },
            { title: 'Search Flights', desc: 'Explore available departure options in sandbox test mode', path: '/customer/flights', icon: Search },
            { title: 'Ask AI Assistant', desc: 'Ask plain-language questions about your travel schedule', path: '/customer/assistant', icon: Sparkles },
            { title: 'Help & Guide', desc: 'Learn how approvals and delay protection work for you', path: '/customer/help', icon: CheckCircle2 },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.path}
                to={card.path}
                className="rounded-2xl bg-white border border-[#FFE5D5] p-5 hover:border-[#762197]/40 transition-colors space-y-2"
              >
                <div className="h-9 w-9 rounded-xl bg-[#F4E8FC] text-[#762197] flex items-center justify-center">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="font-bold text-sm text-[#302B36]">{card.title}</div>
                <p className="text-xs text-[#6D6575] leading-relaxed">{card.desc}</p>
              </Link>
            );
          })}
        </section>
      </div>
    );
  }

  const flight = data.upcomingFlight;

  return (
    <div className="space-y-6">
      {/* Warm Ivory Sunrise Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#FFE5D5] bg-white shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-semibold text-[#762197]">
                <Plane className="h-3.5 w-3.5" />
                Upcoming Journey · {data.upcomingTrip.title}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#302B36] tracking-tight">
                Welcome back, {firstName}
              </h1>
              <p className="text-sm text-[#6D6575]">{data.aiInsights.headline}. {data.aiInsights.advice}</p>
            </div>

            {flight && (
              <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#302B36]">{flight.airline || 'Partner Airlines'}</span>
                    <span className="rounded-full bg-white border border-[#FFE5D5] px-2.5 py-0.5 text-xs font-mono font-semibold text-[#762197]">
                      {flight.flightNumber}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-0.5 text-xs font-semibold text-[#762197]">
                    <Clock className="h-3 w-3" />
                    {formatCountdown(flight.scheduledDeparture)}
                  </span>
                </div>

                {/* Dotted Flight Route */}
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-2xl font-bold text-[#302B36] font-mono">{flight.departureAirport}</div>
                    <div className="text-xs text-[#6D6575]">
                      {new Date(flight.scheduledDeparture).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div className="flex-1 flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-[#762197]" />
                    <div className="flex-1 border-b-2 border-dashed border-[#FFBC12]" />
                    <Plane className="h-5 w-5 text-[#762197]" />
                    <div className="flex-1 border-b-2 border-dashed border-[#FFBC12]" />
                    <div className="h-2 w-2 rounded-full bg-[#FFBC12]" />
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-[#302B36] font-mono">{flight.arrivalAirport}</div>
                    <div className="text-xs text-[#6D6575]">
                      {new Date(flight.scheduledArrival).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#FFE5D5] text-xs">
                  <span className="font-semibold text-[#302B36]">
                    Status: <span className="text-[#762197]">{flight.status || 'SCHEDULED'}</span>
                    {(flight.delayMinutes ?? 0) > 0 && ` · ${flight.delayMinutes} min schedule shift`}
                  </span>
                  {flight.gate && <span className="text-[#6D6575]">Gate {flight.gate}</span>}
                  {flight.terminal && <span className="text-[#6D6575]">Terminal {flight.terminal}</span>}
                </div>
              </div>
            )}

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/customer/trips')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFBC12] hover:bg-[#eab308] text-[#302B36] font-bold text-xs px-4 py-2.5 transition-colors"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Plan a Trip
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/tracking')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4E8FC] hover:bg-[#e8d5f7] text-[#762197] font-semibold text-xs px-4 py-2.5 transition-colors"
              >
                <Radio className="h-3.5 w-3.5" />
                Track My Flight
              </button>
              <button
                type="button"
                onClick={() => navigate('/customer/assistant')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFE5D5] bg-white hover:bg-[#FFF9F1] text-[#302B36] font-semibold text-xs px-4 py-2.5 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#762197]" />
                Ask AI Assistant
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[260px]">
            <img
              src="/images/customer-sunrise-flight.jpg"
              alt="Commercial passenger flight wing cruising smoothly in golden sunrise sky"
              className="w-full h-full object-cover"
            />
            {data.weather && (
              <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/95 backdrop-blur-xs border border-[#FFE5D5] p-3.5 flex items-center justify-between text-xs shadow-md">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-[#FFE5D5] text-[#762197] flex items-center justify-center">
                    <CloudSun className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[#302B36]">
                      {data.weather.city || data.weather.airport} Weather
                    </div>
                    <div className="text-[#6D6575]">{data.weather.condition || 'Clear conditions'}</div>
                  </div>
                </div>
                {typeof data.weather.temperature === 'number' && (
                  <div className="text-base font-bold text-[#762197] font-mono">
                    {Math.round(data.weather.temperature)}°C
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Pending Personal Approval Banner */}
      {data.pendingApprovals.length > 0 && (
        <div className="rounded-2xl border border-[#762197]/30 bg-[#F4E8FC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#762197]">
              <ShieldCheck className="h-4 w-4" />
              Personal Recovery Recommendation Awaiting Your Review
            </div>
            <p className="text-sm text-[#302B36]">
              You have {data.pendingApprovals.length} itinerary recovery option(s) prepared. Review alternative flights and approve or decline at your convenience.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/customer/approvals')}
            className="rounded-xl bg-[#762197] hover:bg-[#5e1979] text-white font-bold text-xs px-5 py-2.5 shrink-0 transition-colors"
          >
            Review My Approvals
          </button>
        </div>
      )}

      {/* Journey Cards Grid: Hotel, Meeting, Airport Pickup, Notifications */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Hotel className="h-4 w-4" /> Hotel Stay
            </span>
            <Link to="/customer/hotels" className="text-xs font-semibold text-[#762197] hover:underline">Manage</Link>
          </div>
          {data.hotels[0] ? (
            <>
              <div className="font-bold text-sm text-[#302B36]">{data.hotels[0].hotelName}</div>
              <div className="text-xs text-[#6D6575]">
                Check-in {new Date(data.hotels[0].checkIn).toLocaleDateString()} · Ref {data.hotels[0].confirmationNumber || 'Confirmed'}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6D6575]">No hotel added yet for this journey.</p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Briefcase className="h-4 w-4" /> Meetings
            </span>
            <Link to="/customer/meetings" className="text-xs font-semibold text-[#762197] hover:underline">Schedule</Link>
          </div>
          {data.meetings[0] ? (
            <>
              <div className="font-bold text-sm text-[#302B36]">{data.meetings[0].title}</div>
              <div className="text-xs text-[#6D6575] flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {new Date(data.meetings[0].scheduledStart).toLocaleString()}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6D6575]">No scheduled meetings linked to this trip.</p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Car className="h-4 w-4" /> Airport Pickup
            </span>
            <Link to="/customer/rides" className="text-xs font-semibold text-[#762197] hover:underline">Arrange</Link>
          </div>
          {data.rides[0] ? (
            <>
              <div className="font-bold text-sm text-[#302B36]">{data.rides[0].provider || 'Airport Transfer'}</div>
              <div className="text-xs text-[#6D6575]">
                {data.rides[0].pickupLocation} → {data.rides[0].dropoffLocation}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#6D6575]">No airport pickup reserved yet.</p>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#FFE5D5] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Bell className="h-4 w-4" /> Updates
            </span>
            <Link to="/customer/notifications" className="text-xs font-semibold text-[#762197] hover:underline">Inbox</Link>
          </div>
          {data.notifications[0] ? (
            <>
              <div className="font-bold text-sm text-[#302B36] truncate">{data.notifications[0].subject || 'Travel Update'}</div>
              <div className="text-xs text-[#6D6575] line-clamp-2">{data.notifications[0].body}</div>
            </>
          ) : (
            <p className="text-xs text-[#6D6575]">All caught up — no unread alerts.</p>
          )}
        </div>
      </div>

      {/* Quick Navigation Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'View My Itinerary', path: '/customer/trips' },
          { label: 'Search Flights', path: '/customer/flights' },
          { label: 'Manage My Bookings', path: '/customer/bookings' },
          { label: 'View Travel Expenses', path: '/customer/expenses' },
        ].map((q) => (
          <Link
            key={q.path}
            to={q.path}
            className="rounded-xl bg-white border border-[#FFE5D5] px-4 py-3 text-center text-xs font-bold text-[#302B36] hover:bg-[#FFE5D5]/50 transition-colors"
          >
            {q.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

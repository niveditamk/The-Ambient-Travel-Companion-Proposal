import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Briefcase,
  Calendar,
  Car,
  Check,
  Clock,
  CloudSun,
  Hotel,
  MapPin,
  MessageSquareHeart,
  Plane,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { customerPortalApi, SSE_URL, type CustomerDashboardData } from '../services/api';
import { useCustomerAuth } from '../contexts/AuthContext';

export function CustomerDashboardPage() {
  const { user, refreshSession } = useCustomerAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<CustomerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const d = await customerPortalApi.getDashboard();
      setData(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
    const verifyHint = searchParams.get('verifyHint');
    if (verifyHint) {
      void customerPortalApi
        .verifyEmail(verifyHint)
        .then((res) => {
          setVerifyMsg(res.message);
          void refreshSession();
          searchParams.delete('verifyHint');
          setSearchParams(searchParams, { replace: true });
        })
        .catch(() => {
          // ignore if already verified
        });
    }

    const sse = new EventSource(SSE_URL, { withCredentials: true });
    sse.onmessage = () => {
      void loadDashboard();
    };
    return () => {
      sse.close();
    };
  }, []);

  if (loading) {
    return (
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-10 text-sm text-[#6B6275]">
        Loading your journeys, flights, hotels, and upcoming approvals...
      </div>
    );
  }

  const upcomingFlight = data?.upcomingFlight ?? null;
  const departureMs = upcomingFlight ? upcomingFlight.scheduledDeparture - Date.now() : 0;
  const hoursToFlight = departureMs > 0 ? Math.max(1, Math.round(departureMs / 3_600_000)) : 0;
  const displayName = data?.profile?.name || user?.name || 'Traveller';

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {verifyMsg && (
        <div role="status" className="rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] px-4 py-3 text-xs font-semibold text-[#302B36] flex items-center gap-2">
          <Check className="h-4 w-4 text-[#762197]" /> {verifyMsg}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-[#762197]/40 bg-[#FFE5D5] px-4 py-3 text-xs font-semibold text-[#302B36] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              void loadDashboard();
            }}
            className="rounded-lg bg-[#FFBC12] px-3 py-1 text-[11px] font-bold text-[#302B36] shrink-0"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Personalised Welcome & Upcoming Journey Banner */}
      <section className="rounded-3xl border border-[#FFE5D5] bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-xs">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-[11px] font-bold text-[#762197]">
              <Sparkles className="h-3.5 w-3.5" /> Personal Aviation Concierge
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#302B36]">
              Welcome back, {displayName}
            </h1>
            {upcomingFlight ? (
              <p className="text-xs sm:text-sm text-[#6B6275]">
                Your next scheduled sector is <strong>{upcomingFlight.flightNumber}</strong> ({upcomingFlight.departureAirport} to {upcomingFlight.arrivalAirport})
                {hoursToFlight > 0 ? ` — departing in about ${hoursToFlight}h.` : '.'}
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-[#6B6275]">
                You have no upcoming journeys registered yet. Start a trip or search flights to activate personal disruption monitoring.
              </p>
            )}
          </div>

          {upcomingFlight ? (
            <div className="rounded-2xl border border-[#FFE5D5] bg-[#FFF9F1] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#762197]">
                  {upcomingFlight.airline || 'Commercial Carrier'} · {upcomingFlight.flightNumber}
                </span>
                <span className="rounded-full bg-[#FFE5D5] px-2.5 py-0.5 font-bold text-[#302B36]">
                  {(upcomingFlight.delayMinutes || 0) > 0
                    ? `${upcomingFlight.delayMinutes} min delay`
                    : upcomingFlight.status || 'SCHEDULED'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-2xl font-bold font-mono text-[#302B36]">{upcomingFlight.departureAirport}</div>
                  <div className="text-[11px] text-[#6B6275]">
                    {new Date(upcomingFlight.scheduledDeparture).toLocaleString()}
                  </div>
                </div>
                <div className="flex-1 flex items-center gap-2 px-2">
                  <span className="flex-1 border-b-2 border-dotted border-[#762197]/50" />
                  <span className="h-8 w-8 rounded-full bg-[#FFBC12] flex items-center justify-center text-[#302B36]">
                    <Plane className="h-4 w-4" />
                  </span>
                  <span className="flex-1 border-b-2 border-dotted border-[#762197]/50" />
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold font-mono text-[#302B36]">{upcomingFlight.arrivalAirport}</div>
                  <div className="text-[11px] text-[#6B6275]">
                    {new Date(upcomingFlight.scheduledArrival).toLocaleTimeString()}
                  </div>
                </div>
              </div>
              {(upcomingFlight.terminal || upcomingFlight.gate) && (
                <div className="text-[11px] text-[#6B6275] pt-1 border-t border-[#FFE5D5]">
                  {upcomingFlight.terminal ? `Terminal ${upcomingFlight.terminal} · ` : ''}
                  {upcomingFlight.gate ? `Gate ${upcomingFlight.gate}` : ''}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <Link
                to="/flights"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFBC12] px-5 py-2.5 text-xs font-bold text-[#302B36]"
              >
                <Plus className="h-4 w-4" /> Create Your First Trip
              </Link>
              <Link
                to="/bookings"
                className="inline-flex items-center gap-2 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-5 py-2.5 text-xs font-bold text-[#762197]"
              >
                Add Existing Booking
              </Link>
            </div>
          )}

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: 'Book a Flight', to: '/flights', icon: Search },
              { label: 'My Trips', to: '/trips', icon: Briefcase },
              { label: 'Track Flight', to: '/tracking', icon: MapPin },
              { label: 'Ask AI Assistant', to: '/assistant', icon: MessageSquareHeart },
              { label: 'Approvals', to: '/approvals', icon: Check },
            ].map((act) => (
              <Link
                key={act.to}
                to={act.to}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] hover:bg-[#F4E8FC] px-3 py-1.5 text-xs font-bold text-[#302B36] transition-colors"
              >
                <act.icon className="h-3.5 w-3.5 text-[#762197]" /> {act.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[240px]">
          <img
            src="/images/jetliner-wing-clouds.svg"
            alt="Aircraft wing above golden sunlight clouds"
            className="w-full h-full object-cover"
          />
          {data?.weather && (
            <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/92 border border-[#FFE5D5] p-3 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#302B36]">
                <CloudSun className="h-4 w-4 text-[#762197]" />
                {data.weather.city || data.weather.airport || 'Destination Weather'}
              </div>
              <span className="font-semibold text-[#762197]">
                {data.weather.condition || 'Clear'} {data.weather.temperature ? `· ${data.weather.temperature}°C` : ''}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* AI Concierge Insights + Pending Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#302B36] flex items-center gap-2">
              <MessageSquareHeart className="h-4 w-4 text-[#762197]" /> AI Travel Companion Guidance
            </h2>
            <span className="rounded-full bg-[#F4E8FC] px-2.5 py-0.5 text-[10px] font-bold text-[#762197]">
              {data?.aiInsights.tone || 'CALM'}
            </span>
          </div>
          <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4">
            <div className="text-sm font-bold text-[#302B36]">{data?.aiInsights.headline}</div>
            <p className="text-xs text-[#6B6275] mt-1 leading-relaxed">{data?.aiInsights.advice}</p>
          </div>
          <Link to="/assistant" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#762197] hover:underline">
            Open AI Travel Assistant →
          </Link>
        </section>

        <section className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#302B36] flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#762197]" /> Pending Personal Approvals ({data?.pendingApprovals.length ?? 0})
            </h2>
            <Link to="/approvals" className="text-xs font-bold text-[#762197] hover:underline">Open Approval Centre</Link>
          </div>
          {!data || data.pendingApprovals.length === 0 ? (
            <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 text-xs text-[#6B6275]">
              No pending recovery decisions right now. Any rebooking proposals requiring your permission will appear here immediately.
            </div>
          ) : (
            <div className="space-y-2">
              {data.pendingApprovals.slice(0, 3).map((ap) => (
                <Link
                  key={ap.id}
                  to="/approvals"
                  className="block rounded-2xl border border-[#FFBC12] bg-[#FFF9F1] p-3 text-xs hover:bg-[#FFE5D5]/50"
                >
                  <div className="font-bold text-[#302B36]">Recovery Proposal #{ap.id.slice(0, 8)}</div>
                  <div className="text-[#762197] font-semibold mt-0.5">Review &amp; Approve or Reject →</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Commitments Summary: Hotels, Meetings, Airport Rides, Notifications */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Hotel className="h-4 w-4" /> Hotels
            </span>
            <Link to="/hotels" className="text-[11px] font-bold text-[#762197]">View</Link>
          </div>
          <div className="text-2xl font-bold text-[#302B36]">{data?.hotels.length ?? 0}</div>
          <div className="text-xs text-[#6B6275]">
            {data?.hotels[0]?.hotelName || 'No hotel reservations linked'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Calendar className="h-4 w-4" /> Meetings
            </span>
            <Link to="/meetings" className="text-[11px] font-bold text-[#762197]">View</Link>
          </div>
          <div className="text-2xl font-bold text-[#302B36]">{data?.meetings.length ?? 0}</div>
          <div className="text-xs text-[#6B6275]">
            {data?.meetings[0]?.title || 'No scheduled appointments'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Car className="h-4 w-4" /> Airport Transfers
            </span>
            <Link to="/rides" className="text-[11px] font-bold text-[#762197]">View</Link>
          </div>
          <div className="text-2xl font-bold text-[#302B36]">{data?.rides.length ?? 0}</div>
          <div className="text-xs text-[#6B6275]">
            {data?.rides[0]?.dropoffLocation || 'No pickups scheduled'}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FFE5D5] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#762197] flex items-center gap-1.5">
              <Bell className="h-4 w-4" /> Notifications
            </span>
            <Link to="/notifications" className="text-[11px] font-bold text-[#762197]">View</Link>
          </div>
          <div className="text-2xl font-bold text-[#302B36]">
            {data?.notifications.filter((n) => n.isRead === 0).length ?? 0}
          </div>
          <div className="text-xs text-[#6B6275] flex items-center gap-1">
            <Clock className="h-3 w-3" /> Unread travel updates
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Search, Users, Plane, ArrowRight } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, Column } from '../components/ui/DataTable';
import { BoardingPassCard, DelayStatusBadge, RouteCorridorBadge } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiTraveller } from '../services/api';

export function TripList() {
  const navigate = useNavigate();
  const { trips, loading } = useTrips();
  const [viewMode, setViewMode] = useState<'TRIPS' | 'TRAVELLERS'>('TRIPS');
  const [activeTab, setActiveTab] = useState<'ALL' | 'DISRUPTED' | 'RECOVERING' | 'MONITORING' | 'COMPLETED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [travellers, setTravellers] = useState<ApiTraveller[]>([]);

  useEffect(() => {
    api.getTravellers().then(setTravellers).catch(() => null);
  }, []);

  const filteredTrips = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return trips.filter((trip) => {
      const matchesTab = activeTab === 'ALL' || trip.status === activeTab;
      const matchesSearch =
        !q ||
        trip.title.toLowerCase().includes(q) ||
        trip.travellerName.toLowerCase().includes(q) ||
        trip.route.toLowerCase().includes(q) ||
        trip.id.toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    });
  }, [trips, activeTab, searchQuery]);

  const filteredTravellers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return travellers;
    return travellers.filter(
      (t) =>
        `${t.firstName} ${t.lastName}`.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [travellers, searchQuery]);

  const tabs: Array<{ key: typeof activeTab; label: string; count: number }> = [
    { key: 'ALL', label: 'All Trips', count: trips.length },
    { key: 'DISRUPTED', label: 'Disrupted', count: trips.filter((t) => t.status === 'DISRUPTED').length },
    { key: 'RECOVERING', label: 'Recovering', count: trips.filter((t) => t.status === 'RECOVERING').length },
    { key: 'MONITORING', label: 'Monitoring', count: trips.filter((t) => t.status === 'MONITORING').length },
    { key: 'COMPLETED', label: 'Completed', count: trips.filter((t) => t.status === 'COMPLETED').length },
  ];

  const tripCols: Column<(typeof filteredTrips)[number]>[] = [
    {
      key: 'id',
      header: 'Trip & Title',
      sortable: true,
      render: (t) => (
        <div>
          <div className="font-semibold text-[#102A43]">{t.title}</div>
          <div className="text-[11px] font-mono text-[#52677D]">
            {t.id} · {t.travellerName}
          </div>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Route / Legs',
      sortable: true,
      render: (t) => {
        const parts = t.route.split('→').map((s) => s.trim());
        const orig = t.flightLegs[0]?.origin || parts[0] || 'SFO';
        const dest = t.flightLegs[t.flightLegs.length - 1]?.destination || parts[parts.length - 1] || 'JFK';
        return (
          <div className="space-y-1">
            <RouteCorridorBadge origin={orig} destination={dest} disrupted={t.status === 'DISRUPTED'} compact />
            <div className="text-[11px] font-mono text-[#2563EB]">
              {t.flightLegs.length} leg{t.flightLegs.length === 1 ? '' : 's'} · {t.meetings.length} mtg · {t.hotels.length} hotel
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (t) => <DelayStatusBadge status={t.status} delayMinutes={t.delayMinutes} />,
    },
    {
      key: 'pArriveOnTime',
      header: 'P(Arrive)',
      sortable: true,
      render: (t) => <span className="font-mono font-semibold text-[#2563EB]">{t.pArriveOnTime}%</span>,
    },
    {
      key: 'delayMinutes',
      header: 'Delay',
      sortable: true,
      render: (t) => (
        <span className={t.delayMinutes > 0 ? 'font-mono font-semibold text-[#D97706]' : 'font-mono font-medium text-[#2563EB]'}>
          {t.delayMinutes > 0 ? `+${t.delayMinutes}m` : 'On Time'}
        </span>
      ),
    },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (t) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/trips/${t.id}`);
          }}
          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
        >
          Inspect
        </Button>
      ),
    },
  ];

  const travellerCols: Column<ApiTraveller>[] = [
    {
      key: 'firstName',
      header: 'Traveller',
      sortable: true,
      render: (t) => (
        <div>
          <div className="font-semibold text-[#102A43]">
            {t.firstName} {t.lastName}
          </div>
          <div className="text-[11px] font-mono text-[#52677D]">{t.id}</div>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Contact Email',
      sortable: true,
      render: (t) => <span className="font-mono text-xs text-[#52677D]">{t.email}</span>,
    },
    {
      key: 'phone',
      header: 'Mobile / SMS',
      render: (t) => <span className="font-mono text-xs text-[#52677D]">{t.phone || 'Not set'}</span>,
    },
    {
      key: 'tripsCount',
      header: 'Linked Trips',
      render: (t) => (
        <Badge variant="info">{trips.filter((tr) => tr.travellerId === t.id).length} trips</Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Terminal Departure Visual Header */}
      <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
        <img
          src="/images/terminal-departure.jpg"
          alt="Airport Departure Terminal Operations"
          className="w-full h-36 sm:h-40 object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/85 to-transparent p-5 flex flex-col justify-end">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
            Passenger &amp; Itinerary Manifest
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
            Corporate Trips, Boarding Passes &amp; Executive Travellers
          </h2>
        </div>
      </div>

      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-[#D8E5F2] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setViewMode('TRIPS')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'TRIPS' ? 'bg-[#2563EB] text-white' : 'text-[#52677D] hover:text-[#102A43]'
            }`}
          >
            <Plane className="h-3.5 w-3.5" /> Trips &amp; Legs ({trips.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TRAVELLERS')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'TRAVELLERS' ? 'bg-[#2563EB] text-white' : 'text-[#52677D] hover:text-[#102A43]'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Travellers ({travellers.length})
          </button>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate('/register-itinerary')}
          leftIcon={<PlusCircle className="h-4 w-4" />}
        >
          Register Traveller &amp; Trip
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 rounded-xl bg-white border border-[#D8E5F2] shadow-xs">
        {viewMode === 'TRIPS' ? (
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  activeTab === tab.key
                    ? 'bg-[#EAF4FF] text-[#1E40AF] border border-[#2563EB]/30'
                    : 'text-[#52677D] hover:text-[#102A43] hover:bg-[#F3F8FD]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] opacity-80">({tab.count})</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-[#52677D] font-medium px-2">Registered Executive Travellers Directory</div>
        )}

        <div className="relative w-full md:w-72">
          <Search className="h-3.5 w-3.5 text-[#52677D] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={viewMode === 'TRIPS' ? 'Filter by route, traveller, ID...' : 'Search traveller or email...'}
            aria-label="Filter directory"
            className="w-full rounded-md border border-[#D8E5F2] bg-[#F3F8FD] pl-8 pr-3 py-1.5 text-xs text-[#102A43] placeholder-[#52677D]/70 focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {viewMode === 'TRIPS' ? (
        <div className="space-y-5">
          {filteredTrips.slice(0, 2).map((t) =>
            t.flightLegs[0] ? (
              <BoardingPassCard
                key={`bp-${t.id}`}
                flightNumber={t.flightLegs[0].flightNumber}
                airline={t.flightLegs[0].airline}
                origin={t.flightLegs[0].origin}
                destination={t.flightLegs[t.flightLegs.length - 1]?.destination || t.flightLegs[0].destination}
                scheduledDeparture={t.flightLegs[0].scheduledDeparture}
                scheduledArrival={t.flightLegs[t.flightLegs.length - 1]?.scheduledArrival || t.flightLegs[0].scheduledArrival}
                status={t.flightLegs[0].status}
                delayMinutes={t.delayMinutes}
                travellerName={t.travellerName}
                terminal={t.flightLegs[0].terminal}
                gate={t.flightLegs[0].gate}
                tripStatus={t.status}
                footerActions={
                  <Button variant="primary" size="sm" onClick={() => navigate(`/trips/${t.id}`)}>
                    Open Dossier
                  </Button>
                }
              />
            ) : null
          )}
          <Card noPadding>
            <DataTable
              columns={tripCols}
              data={filteredTrips}
              keyExtractor={(t) => t.id}
              pageSize={10}
              loading={loading}
              onRowClick={(t) => navigate(`/trips/${t.id}`)}
              emptyMessage="No trips match the selected status or search filter."
            />
          </Card>
        </div>
      ) : (
        <Card noPadding>
          <DataTable
            columns={travellerCols}
            data={filteredTravellers}
            keyExtractor={(t) => t.id}
            pageSize={10}
            emptyMessage="No travellers registered yet."
          />
        </Card>
      )}
    </div>
  );
}

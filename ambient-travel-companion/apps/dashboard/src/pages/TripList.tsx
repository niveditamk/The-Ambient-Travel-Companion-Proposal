import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Search, Users, Plane, ArrowRight } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, Column } from '../components/ui/DataTable';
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
          <div className="font-semibold text-slate-100">{t.title}</div>
          <div className="text-[11px] font-mono text-slate-400">
            {t.id} · {t.travellerName}
          </div>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Route / Legs',
      sortable: true,
      render: (t) => (
        <div>
          <div className="font-mono text-slate-200">{t.route}</div>
          <div className="text-[11px] font-mono text-[#55A9FF]">
            {t.flightLegs.length} leg{t.flightLegs.length === 1 ? '' : 's'} · {t.meetings.length} mtg · {t.hotels.length} hotel
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (t) => (
        <Badge
          variant={t.status === 'DISRUPTED' ? 'danger' : t.status === 'RECOVERING' ? 'warning' : 'success'}
          pulse={t.status === 'DISRUPTED'}
        >
          {t.status}
        </Badge>
      ),
    },
    {
      key: 'pArriveOnTime',
      header: 'P(Arrive)',
      sortable: true,
      render: (t) => <span className="font-mono font-semibold text-[#20C7B7]">{t.pArriveOnTime}%</span>,
    },
    {
      key: 'delayMinutes',
      header: 'Delay',
      sortable: true,
      render: (t) => (
        <span className={t.delayMinutes > 0 ? 'font-mono text-amber-300' : 'font-mono text-emerald-400'}>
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
          <div className="font-semibold text-slate-100">
            {t.firstName} {t.lastName}
          </div>
          <div className="text-[11px] font-mono text-slate-400">{t.id}</div>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Contact Email',
      sortable: true,
      render: (t) => <span className="font-mono text-xs text-slate-300">{t.email}</span>,
    },
    {
      key: 'phone',
      header: 'Mobile / SMS',
      render: (t) => <span className="font-mono text-xs text-slate-300">{t.phone || 'Not set'}</span>,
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
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-md border border-[#293B50] bg-[#192B40] p-1">
          <button
            type="button"
            onClick={() => setViewMode('TRIPS')}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'TRIPS' ? 'bg-[#16263A] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plane className="h-3.5 w-3.5" /> Trips &amp; Legs ({trips.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('TRAVELLERS')}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              viewMode === 'TRAVELLERS' ? 'bg-[#16263A] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Travellers ({travellers.length})
          </button>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate('/register')}
          leftIcon={<PlusCircle className="h-4 w-4" />}
        >
          Register Traveller &amp; Trip
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 rounded-lg bg-[#192B40] border border-[#293B50]">
        {viewMode === 'TRIPS' ? (
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                  activeTab === tab.key
                    ? 'bg-[#16263A] text-[#20C7B7] border border-[#293B50]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#16263A]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] text-slate-400">({tab.count})</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-400 font-medium px-2">Registered Executive Travellers Directory</div>
        )}

        <div className="relative w-full md:w-72">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={viewMode === 'TRIPS' ? 'Filter by route, traveller, ID...' : 'Search traveller or email...'}
            aria-label="Filter directory"
            className="w-full rounded-md border border-[#293B50] bg-[#111E30] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
          />
        </div>
      </div>

      {viewMode === 'TRIPS' ? (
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

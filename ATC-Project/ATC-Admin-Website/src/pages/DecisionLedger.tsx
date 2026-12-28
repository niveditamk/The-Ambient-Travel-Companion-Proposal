import { useCallback, useEffect, useMemo, useState } from 'react';
import { Play, RefreshCw, Scale, Search } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { AviationPageBanner, RouteCorridorBadge, DelayStatusBadge } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiLedgerEntry } from '../services/api';

export function DecisionLedger() {
  const { trips, loading: tripsLoading } = useTrips();
  const [tripId, setTripId] = useState('');
  const [entries, setEntries] = useState<ApiLedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId && trips.length) setTripId(trips[0]!.id);
  }, [tripId, trips]);

  const loadLedger = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);
    try {
      const state = await api.getOrchestrationState(tripId);
      setEntries(state.ledgerEntries ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load decision ledger');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  const handleRun = async () => {
    if (!tripId) return;
    setRunning(true);
    setError(null);
    try {
      await api.runOrchestration(tripId);
      await loadLedger();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orchestration failed');
    } finally {
      setRunning(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        (e.rationale || '').toLowerCase().includes(q) ||
        e.approvalStatus.toLowerCase().includes(q) ||
        e.executionStatus.toLowerCase().includes(q) ||
        String(e.sequenceNumber).includes(q)
    );
  }, [entries, searchQuery]);

  const columns: Column<ApiLedgerEntry>[] = [
    {
      key: 'sequenceNumber',
      header: 'Seq #',
      sortable: true,
      render: (r) => <span className="font-mono font-bold text-[#2563EB]">#{r.sequenceNumber}</span>,
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      render: (r) => <span className="font-mono text-xs text-[#52677D]">{new Date(r.timestamp).toLocaleString()}</span>,
    },
    {
      key: 'rationale',
      header: 'Decision Rationale',
      render: (r) => <span className="text-xs text-[#102A43]">{r.rationale || 'Recorded'}</span>,
    },
    {
      key: 'probabilities',
      header: 'Probabilities',
      render: (r) => {
        try {
          const p = r.probabilityEstimates ? JSON.parse(r.probabilityEstimates) : {};
          return (
            <span className="font-mono text-xs text-[#52677D]">
              P(arr)={p.pArriveByDeadline != null ? `${(p.pArriveByDeadline * 100).toFixed(1)}%` : '—'}
              {p.pMakeNextLeg != null ? ` · P(conn)=${(p.pMakeNextLeg * 100).toFixed(1)}%` : ''}
            </span>
          );
        } catch {
          return <span className="text-xs text-[#52677D]">—</span>;
        }
      },
    },
    {
      key: 'approvalStatus',
      header: 'Approval',
      sortable: true,
      render: (r) => (
        <Badge
          variant={
            r.approvalStatus === 'APPROVED' || r.approvalStatus === 'AUTO'
              ? 'success'
              : r.approvalStatus === 'REJECTED'
              ? 'danger'
              : 'warning'
          }
        >
          {r.approvalStatus}
        </Badge>
      ),
    },
    {
      key: 'executionStatus',
      header: 'Execution',
      sortable: true,
      render: (r) => <Badge variant={r.executionStatus.includes('COMPLETED') ? 'info' : 'neutral'}>{r.executionStatus}</Badge>,
    },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/atc-control-tower.jpg"
        imageAlt="Air Traffic Control Policy and Audit Ledger"
        eyebrow="Append-Only Decision Traceability"
        title="Flight Disruption Policy Ledger & Cryptographic Audit Trail"
        subtitle="Immutable record of agent probability estimates, policy gates, approvals, and execution state transitions per itinerary."
        badgeText="AUDIT LEDGER"
        origin={trips.find((t) => t.id === tripId)?.flightLegs[0]?.origin || 'SFO'}
        destination={trips.find((t) => t.id === tripId)?.flightLegs[0]?.destination || 'JFK'}
      />

      <Card>
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Scale className="h-4 w-4 text-[#2563EB]" />
            <select
              aria-label="Trip selector"
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              className="min-w-72 rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            {(() => {
              const selectedTrip = trips.find((t) => t.id === tripId);
              const firstLeg = selectedTrip?.flightLegs[0];
              if (!selectedTrip || !firstLeg) return null;
              return (
                <div className="flex items-center gap-2 flex-wrap">
                  <RouteCorridorBadge
                    origin={firstLeg.origin}
                    destination={selectedTrip.flightLegs[selectedTrip.flightLegs.length - 1]?.destination || firstLeg.destination}
                    disrupted={selectedTrip.status === 'DISRUPTED'}
                    compact
                  />
                  <DelayStatusBadge status={selectedTrip.status} delayMinutes={selectedTrip.delayMinutes} />
                </div>
              );
            })()}
            <Button size="sm" variant="outline" onClick={() => void loadLedger()} loading={loading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => void handleRun()} loading={running} disabled={!tripId} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Append Decision Run
            </Button>
          </div>
          <div className="relative w-full md:w-64">
            <Search className="h-3.5 w-3.5 text-[#52677D] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              placeholder="Filter rationale or status..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search decision ledger"
              className="w-full rounded-md border border-[#D8E5F2] bg-white pl-8 pr-3 py-1.5 text-xs text-[#102A43] placeholder-[#52677D]/70 focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {error && <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">{error}</div>}

      <Card title={`Append-Only Decision Ledger (${filtered.length})`} subtitle="Chronological immutable policy audit log" noPadding>
        <DataTable
          columns={columns}
          data={filtered}
          keyExtractor={(r) => r.id}
          pageSize={10}
          loading={loading}
          emptyMessage='No decision entries yet. Click "Append Decision Run" above.'
        />
      </Card>
    </div>
  );
}

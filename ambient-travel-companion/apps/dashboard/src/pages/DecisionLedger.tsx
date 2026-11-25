import { useCallback, useEffect, useMemo, useState } from 'react';
import { Play, RefreshCw, Scale, Search } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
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
      render: (r) => <span className="font-mono font-bold text-[#55A9FF]">#{r.sequenceNumber}</span>,
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      render: (r) => <span className="font-mono text-xs text-slate-300">{new Date(r.timestamp).toLocaleString()}</span>,
    },
    {
      key: 'rationale',
      header: 'Decision Rationale',
      render: (r) => <span className="text-xs text-slate-200">{r.rationale || 'Recorded'}</span>,
    },
    {
      key: 'probabilities',
      header: 'Probabilities',
      render: (r) => {
        try {
          const p = r.probabilityEstimates ? JSON.parse(r.probabilityEstimates) : {};
          return (
            <span className="font-mono text-xs text-slate-300">
              P(arr)={p.pArriveByDeadline != null ? `${(p.pArriveByDeadline * 100).toFixed(1)}%` : '—'}
              {p.pMakeNextLeg != null ? ` · P(conn)=${(p.pMakeNextLeg * 100).toFixed(1)}%` : ''}
            </span>
          );
        } catch {
          return <span className="text-xs text-slate-500">—</span>;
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
      <Card>
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Scale className="h-4 w-4 text-[#55A9FF]" />
            <select
              aria-label="Trip selector"
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              className="min-w-72 rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={() => void loadLedger()} loading={loading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Button size="sm" variant="primary" onClick={() => void handleRun()} loading={running} disabled={!tripId} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Append Decision Run
            </Button>
          </div>
          <div className="relative w-full md:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              placeholder="Filter rationale or status..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search decision ledger"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {error && <div className="p-3.5 rounded-md bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">{error}</div>}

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

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Play, Shield, XCircle } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { AviationPageBanner, RouteCorridorBadge, DelayStatusBadge } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiVerificationResult } from '../services/api';

export function VerificationDashboard() {
  const { trips, loading: tripsLoading } = useTrips();
  const [tripId, setTripId] = useState('');
  const [results, setResults] = useState<ApiVerificationResult[]>([]);
  const [summary, setSummary] = useState<{ total: number; passedCount: number; failedCount: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId && trips.length) setTripId(trips[0]!.id);
  }, [tripId, trips]);

  const loadExisting = useCallback(async () => {
    if (!tripId) return;
    try {
      const rows = await api.getVerifications(tripId);
      setResults(rows);
      if (rows.length > 0) {
        const latest14 = rows.slice(0, 14);
        const passed = latest14.filter((r) => Boolean(r.passed)).length;
        setSummary({ total: latest14.length, passedCount: passed, failedCount: latest14.length - passed });
      } else {
        setSummary(null);
      }
    } catch {
      // ignore
    }
  }, [tripId]);

  useEffect(() => {
    void loadExisting();
  }, [loadExisting]);

  const handleRunSuite = async () => {
    if (!tripId) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runVerifications(tripId);
      setResults(res.results);
      setSummary({ total: res.total, passedCount: res.passedCount, failedCount: res.failedCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification run failed');
    } finally {
      setRunning(false);
    }
  };

  const columns: Column<ApiVerificationResult>[] = [
    {
      key: 'verifierType',
      header: 'Verifier Check',
      sortable: true,
      render: (r) => <span className="font-mono text-xs font-semibold text-[#102A43]">{r.verifierType}</span>,
    },
    {
      key: 'category',
      header: 'Domain',
      sortable: true,
      render: (r) => {
        let cat = r.category || 'Verification';
        if (!r.category && r.details) {
          try {
            cat = JSON.parse(r.details).category || cat;
          } catch {
            // ignore
          }
        }
        return <Badge variant="info">{cat}</Badge>;
      },
    },
    {
      key: 'passed',
      header: 'Outcome',
      sortable: true,
      render: (r) =>
        r.passed ? (
          <Badge variant="success">
            <CheckCircle2 className="h-3 w-3 mr-1 inline" /> PASSED
          </Badge>
        ) : (
          <Badge variant="danger">
            <XCircle className="h-3 w-3 mr-1 inline" /> FAILED
          </Badge>
        ),
    },
    {
      key: 'details',
      header: 'Verification Evidence',
      render: (r) => {
        let text = r.detailsText || '';
        if (!text && r.details) {
          try {
            text = JSON.parse(r.details).details || r.details;
          } catch {
            text = r.details;
          }
        }
        return <span className="text-xs text-[#52677D]">{text}</span>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/aircraft-takeoff-runway.jpg"
        imageAlt="Flight Airworthiness and Recovery Verification"
        eyebrow="14 Independent Safety Verifiers"
        title="Post-Decision Verification Matrix & Mathematical Invariant Guard"
        subtitle="Continuous automated checks across MCP contracts, time arithmetic, risk bounds, quorum approvals, and provider confirmations."
        badgeText="14 VERIFIERS"
        origin={trips.find((t) => t.id === tripId)?.flightLegs[0]?.origin || 'SFO'}
        destination={trips.find((t) => t.id === tripId)?.flightLegs[0]?.destination || 'LHR'}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Shield className="h-4 w-4 text-[#2563EB]" />
            <select
              aria-label="Trip selector for verification suite"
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
            <Button variant="primary" size="sm" loading={running} disabled={!tripId} onClick={() => void handleRunSuite()} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Run 14 Verifiers Live
            </Button>
          </div>
          {summary && (
            <div className="flex items-center gap-2 font-mono text-xs flex-wrap">
              {trips.find((t) => t.id === tripId)?.flightLegs[0] && (
                <>
                  <RouteCorridorBadge
                    origin={trips.find((t) => t.id === tripId)!.flightLegs[0]!.origin}
                    destination={trips.find((t) => t.id === tripId)!.flightLegs[0]!.destination}
                    disrupted={trips.find((t) => t.id === tripId)!.status === 'DISRUPTED'}
                    compact
                  />
                  <DelayStatusBadge
                    status={trips.find((t) => t.id === tripId)!.status}
                    delayMinutes={trips.find((t) => t.id === tripId)!.delayMinutes}
                  />
                </>
              )}
              <Badge variant="success">Passed: {summary.passedCount}</Badge>
              <Badge variant={summary.failedCount > 0 ? 'danger' : 'neutral'}>Failed: {summary.failedCount}</Badge>
            </div>
          )}
        </div>
      </Card>

      {error && <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">{error}</div>}

      <Card title="14 Independent Verification Matrix" subtitle="Persisted SQLite invariant checks across contracts, math bounds, approvals, and E2E state" noPadding>
        <DataTable
          columns={columns}
          data={results.slice(0, 14)}
          keyExtractor={(r) => r.id}
          emptyMessage='No verification runs recorded yet for this trip. Click "Run 14 Verifiers Live".'
        />
      </Card>
    </div>
  );
}

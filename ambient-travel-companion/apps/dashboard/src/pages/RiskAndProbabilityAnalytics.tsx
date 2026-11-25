import { useCallback, useEffect, useState } from 'react';
import { Calculator, Play, RefreshCw, Target } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProbabilityGauge } from '../components/ui/ProbabilityGauge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { BarDistributionChart, HorizontalComparisonChart } from '../components/ui/Charts';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiDecisionRecord } from '../services/api';

export function RiskAndProbabilityAnalytics() {
  const { trips, loading: tripsLoading } = useTrips();
  const [tripId, setTripId] = useState('');
  const [decision, setDecision] = useState<ApiDecisionRecord | null>(null);

  const [delayMin, setDelayMin] = useState(90);
  const [etaFromNow, setEtaFromNow] = useState(120);
  const [deadlineFromNow, setDeadlineFromNow] = useState(140);
  const [bufferMin, setBufferMin] = useState(45);

  const [mlOutput, setMlOutput] = useState<{
    pArrive: number;
    p10: number;
    p50: number;
    p90: number;
    riskMultiplier: number;
    factors: string[];
    pMakeNextLeg: number;
    connectionRecommendation: string;
    brierScore: number;
    calibrationError: number;
    disruptionProb?: number;
    expectedDelaySklearn?: number;
    selectedModel?: string;
    executedAt: string;
  } | null>(null);
  const [mlError, setMlError] = useState<string | null>(null);
  const [predicting, setPredicting] = useState(false);

  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getAnalyticsOverview>> | null>(null);
  const [mlBenchmarks, setMlBenchmarks] = useState<Awaited<ReturnType<typeof api.getMlModels>> | null>(null);

  const loadGlobalMetrics = useCallback(() => {
    api.getAnalyticsOverview().then(setAnalytics).catch(() => null);
    api.getMlModels().then(setMlBenchmarks).catch(() => null);
  }, []);

  useEffect(() => {
    loadGlobalMetrics();
  }, [loadGlobalMetrics]);

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips[0]!.id);
    }
  }, [tripId, trips]);

  const selectedTrip = trips.find((t) => t.id === tripId);

  const runMlPrediction = useCallback(
    async (overrides?: { delay: number; eta: number; deadline: number; buffer: number }) => {
      const d = overrides?.delay ?? delayMin;
      const e = Math.max(1, overrides?.eta ?? etaFromNow);
      const dl = Math.max(1, overrides?.deadline ?? deadlineFromNow);
      const buf = overrides?.buffer ?? bufferMin;

      setPredicting(true);
      setMlError(null);
      try {
        const [arr, risk, conn, evalRes, disrupt] = await Promise.all([
          api.predictArrival({
            estimated_arrival_minutes_from_now: e,
            deadline_minutes_from_now: dl,
            delay_minutes: d,
            is_domestic: true,
          }),
          api.predictRisk({
            delay_minutes: d,
            weather_severity: d > 60 ? 0.7 : 0.2,
            congestion_score: 0.6,
            hour_of_day: new Date().getHours(),
          }),
          api.predictConnection({ buffer_minutes: buf, delay_minutes: d }),
          api.evaluateModel({
            predictions: [0.92, 0.88, 0.18, 0.25, 0.85, 0.12],
            targets: [1, 1, 0, 0, 1, 0],
            baseline_predictions: [0.65, 0.65, 0.45, 0.45, 0.6, 0.4],
          }),
          api
            .predictDisruption({
              airline: selectedTrip?.flightLegs[0]?.airline?.slice(0, 2).toUpperCase() || 'UA',
              origin: selectedTrip?.flightLegs[0]?.origin || 'SFO',
              day_of_week: new Date().getDay(),
              scheduled_hour: new Date().getHours(),
              weather_severity: d > 60 ? 0.7 : 0.2,
              airport_congestion: 0.55,
              connection_buffer_min: Math.max(0, buf),
            })
            .catch(() => null),
        ]);

        setMlOutput({
          pArrive: arr.p_arrive_by_deadline,
          p10: arr.p10_minutes,
          p50: arr.p50_minutes,
          p90: arr.p90_minutes,
          riskMultiplier: risk.risk_multiplier,
          factors: risk.factors,
          pMakeNextLeg: conn.p_make_next_leg,
          connectionRecommendation: conn.recommendation,
          brierScore: evalRes.brier_score,
          calibrationError: evalRes.calibration_error,
          disruptionProb: disrupt?.disruption_probability,
          expectedDelaySklearn: disrupt?.expected_delay_minutes,
          selectedModel: disrupt?.selected_model,
          executedAt: new Date().toLocaleTimeString(),
        });
      } catch (err) {
        setMlError(err instanceof Error ? err.message : 'Python ML service (port 8000) is offline');
        setMlOutput(null);
      } finally {
        setPredicting(false);
      }
    },
    [delayMin, etaFromNow, deadlineFromNow, bufferMin, selectedTrip]
  );

  useEffect(() => {
    if (!tripId) return;
    api.getOrchestrationState(tripId).then((s) => setDecision(s.latestDecision)).catch(() => setDecision(null));

    if (selectedTrip) {
      const firstLeg = selectedTrip.flightLegs[0];
      const secondLeg = selectedTrip.flightLegs[1];
      const firstMtg = selectedTrip.meetings[0];
      const delay = firstLeg?.delayMinutes ?? selectedTrip.delayMinutes ?? 0;
      const now = Date.now();
      const estArrivalMs = firstLeg
        ? new Date(firstLeg.scheduledArrival).getTime() + delay * 60_000
        : now + 120 * 60_000;
      const etaMin = Math.max(10, Math.round((estArrivalMs - now) / 60_000));
      const dlMin = firstMtg
        ? Math.max(15, Math.round((new Date(firstMtg.startTime).getTime() - now) / 60_000))
        : etaMin + 90;
      const connBuf = secondLeg
        ? Math.round((new Date(secondLeg.scheduledDeparture).getTime() - estArrivalMs) / 60_000)
        : 60;

      setDelayMin(delay);
      setEtaFromNow(etaMin);
      setDeadlineFromNow(dlMin);
      setBufferMin(connBuf);
      void runMlPrediction({ delay, eta: etaMin, deadline: dlMin, buffer: connBuf });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, selectedTrip?.id]);

  const classifierCols: Column<NonNullable<typeof mlBenchmarks>['classifiers'][number]>[] = [
    { key: 'model', header: 'Model', render: (c) => <span className="font-mono font-semibold text-white">{c.model}</span> },
    { key: 'roc_auc', header: 'ROC-AUC', sortable: true, render: (c) => <span className="font-mono text-[#55A9FF]">{c.roc_auc.toFixed(3)}</span> },
    { key: 'accuracy', header: 'Accuracy', sortable: true, render: (c) => <span className="font-mono">{(c.accuracy * 100).toFixed(1)}%</span> },
    { key: 'f1', header: 'F1', sortable: true, render: (c) => <span className="font-mono">{c.f1.toFixed(3)}</span> },
    { key: 'brier_score', header: 'Brier ↓', sortable: true, render: (c) => <span className="font-mono text-emerald-400">{c.brier_score.toFixed(4)}</span> },
    { key: 'ece', header: 'ECE ↓', sortable: true, render: (c) => <span className="font-mono text-slate-300">{c.ece.toFixed(4)}</span> },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Target className="h-4 w-4 text-[#55A9FF]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for risk and ML analytics"
              className="rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100 min-w-[240px]"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            {decision && <Badge variant="info">Latest Policy Action: {decision.action}</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadGlobalMetrics} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh Benchmarks
            </Button>
            <Button variant="primary" size="sm" disabled={!tripId || predicting} loading={predicting} onClick={() => void runMlPrediction()} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Run ML Prediction
            </Button>
          </div>
        </div>
      </Card>

      {selectedTrip && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="flex justify-center">
            <ProbabilityGauge
              value={decision?.pArriveByDeadline != null ? Math.round(decision.pArriveByDeadline * 100) : selectedTrip.pArriveOnTime}
              label="P(Arrive by Deadline)"
              subtitle="Log-Normal"
            />
          </Card>
          <Card className="flex justify-center">
            <ProbabilityGauge
              value={decision?.meetingWeight != null ? Math.round(decision.meetingWeight * 100) : selectedTrip.impactScore}
              mode="risk"
              label="Meeting Weight"
              subtitle="Business Impact"
            />
          </Card>
          <Card className="flex justify-center">
            <ProbabilityGauge
              value={decision?.pMakeNextLeg != null ? Math.round(decision.pMakeNextLeg * 100) : selectedTrip.pConnection}
              label="P(Make Next Leg)"
              subtitle="Connection"
            />
          </Card>
          <Card title="Risk Multiplier">
            <div className="text-center py-2 space-y-1">
              <div className="text-3xl font-bold font-mono text-amber-400">
                {(decision?.riskMultiplier ?? mlOutput?.riskMultiplier ?? 1).toFixed(2)}×
              </div>
              <div className="text-[11px] font-mono text-slate-400">Scale: 1.00× – 2.00×</div>
              <div className="text-[11px] text-slate-400">Delay: {delayMin} min</div>
            </div>
          </Card>
        </div>
      )}

      {/* Interactive Python ML Predictor */}
      <Card
        title="Live Python FastAPI ML Inference Sandbox"
        subtitle="Calls /api/ml/predict-arrival, /predict-risk, /predict-connection, /predict-disruption & /evaluate"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="ml-delay" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Delay (min)</label>
              <input id="ml-delay" type="number" value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))} className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-1.5 text-xs font-mono text-white" />
            </div>
            <div>
              <label htmlFor="ml-eta" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">ETA (min from now)</label>
              <input id="ml-eta" type="number" value={etaFromNow} onChange={(e) => setEtaFromNow(Number(e.target.value))} className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-1.5 text-xs font-mono text-white" />
            </div>
            <div>
              <label htmlFor="ml-deadline" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Deadline (min)</label>
              <input id="ml-deadline" type="number" value={deadlineFromNow} onChange={(e) => setDeadlineFromNow(Number(e.target.value))} className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-1.5 text-xs font-mono text-white" />
            </div>
            <div>
              <label htmlFor="ml-buffer" className="block text-[11px] font-mono uppercase text-slate-400 mb-1">Conn Buffer (min)</label>
              <input id="ml-buffer" type="number" value={bufferMin} onChange={(e) => setBufferMin(Number(e.target.value))} className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-1.5 text-xs font-mono text-white" />
            </div>
          </div>

          {mlError && <div className="p-3 rounded-md bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">{mlError}</div>}

          {mlOutput && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Arrival Confidence</div>
                <div className="text-lg font-bold font-mono text-[#55A9FF] mt-0.5">{(mlOutput.pArrive * 100).toFixed(1)}%</div>
                <div className="text-[10px] font-mono text-slate-500">P50 {mlOutput.p50.toFixed(0)}m · P90 {mlOutput.p90.toFixed(0)}m</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">ML Risk Multiplier</div>
                <div className="text-lg font-bold font-mono text-amber-400 mt-0.5">{mlOutput.riskMultiplier.toFixed(2)}×</div>
                <div className="text-[10px] text-slate-400 truncate">{mlOutput.factors.join(', ') || 'nominal'}</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Sklearn Disruption</div>
                <div className="text-lg font-bold font-mono text-rose-400 mt-0.5">
                  {mlOutput.disruptionProb != null ? `${(mlOutput.disruptionProb * 100).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-mono text-slate-500">{mlOutput.selectedModel || 'calibrated'}</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Brier / ECE</div>
                <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">{mlOutput.brierScore.toFixed(4)}</div>
                <div className="text-[10px] font-mono text-slate-500">ECE {mlOutput.calibrationError.toFixed(4)}</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#55A9FF] shrink-0" />
                <div>
                  <div className="text-slate-300 font-medium">{mlOutput.connectionRecommendation}</div>
                  <div className="text-[10px] font-mono text-slate-500">Ran {mlOutput.executedAt}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Real Operational Airline & Airport Disruption Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Airline Delay Comparison" subtitle="Average delay minutes by carrier (SQLite live rows)">
          <HorizontalComparisonChart
            data={(analytics?.airlineComparison ?? []).map((a) => ({
              label: a.airline,
              value: a.avgDelayMinutes,
              meta: `${a.delayedFlights}/${a.flights} delayed`,
              tone: a.avgDelayMinutes >= 45 ? 'rose' : a.avgDelayMinutes >= 15 ? 'amber' : 'emerald',
            }))}
            unit="m"
            emptyLabel="Register flight legs to inspect carrier comparison"
          />
        </Card>

        <Card title="Airport Disruption Hotspots" subtitle="Departure disruptions by origin code">
          <BarDistributionChart
            data={(analytics?.airportDisruptions ?? []).map((ap) => ({
              label: ap.airport,
              value: ap.avgDelayMinutes,
              hint: `${ap.disrupted}/${ap.departures} disrupted`,
              tone: ap.disrupted > 0 ? 'amber' : 'sky',
            }))}
            unit="m"
            ariaLabel="Airport average delay chart"
          />
        </Card>
      </div>

      {/* ML Temporal Split Model Comparison Table */}
      <Card
        title="Model Evaluation & Temporal-Split Benchmarks"
        subtitle={
          mlBenchmarks
            ? `Data: ${mlBenchmarks.data_origin} · Split: ${mlBenchmarks.split_strategy} (${mlBenchmarks.train_rows} train / ${mlBenchmarks.test_rows} test) · Best: ${mlBenchmarks.selected_best_classifier}`
            : 'Scikit-learn classifier comparison (Accuracy, Precision, Recall, F1, ROC-AUC, Brier, ECE)'
        }
        noPadding
      >
        <DataTable
          columns={classifierCols}
          data={mlBenchmarks?.classifiers ?? []}
          keyExtractor={(c) => c.model}
          emptyMessage="ML service benchmark endpoint offline. Start Python ML service on port 8000."
        />
      </Card>
    </div>
  );
}

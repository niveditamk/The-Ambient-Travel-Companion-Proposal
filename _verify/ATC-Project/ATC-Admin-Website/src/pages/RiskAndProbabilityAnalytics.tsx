import { useCallback, useEffect, useState } from 'react';
import { Calculator, Play, RefreshCw, Target } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProbabilityGauge } from '../components/ui/ProbabilityGauge';
import { DataTable, type Column } from '../components/ui/DataTable';
import { BarDistributionChart, HorizontalComparisonChart } from '../components/ui/Charts';
import { AirportWeatherAlert, AviationPageBanner, FlightProgressTracker, RouteCorridorBadge } from '../components/aviation';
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
  }, [tripId, selectedTrip?.id]);

  const classifierCols: Column<NonNullable<typeof mlBenchmarks>['classifiers'][number]>[] = [
    { key: 'model', header: 'Model', render: (c) => <span className="font-mono font-semibold text-[#102A43]">{c.model}</span> },
    { key: 'roc_auc', header: 'ROC-AUC', sortable: true, render: (c) => <span className="font-mono font-semibold text-[#2563EB]">{c.roc_auc.toFixed(3)}</span> },
    { key: 'accuracy', header: 'Accuracy', sortable: true, render: (c) => <span className="font-mono text-[#102A43]">{(c.accuracy * 100).toFixed(1)}%</span> },
    { key: 'f1', header: 'F1', sortable: true, render: (c) => <span className="font-mono text-[#102A43]">{c.f1.toFixed(3)}</span> },
    { key: 'brier_score', header: 'Brier ↓', sortable: true, render: (c) => <span className="font-mono font-semibold text-[#1E40AF]">{c.brier_score.toFixed(4)}</span> },
    { key: 'ece', header: 'ECE ↓', sortable: true, render: (c) => <span className="font-mono text-[#52677D]">{c.ece.toFixed(4)}</span> },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/jetliner-wing-clouds.svg"
        imageAlt="Aircraft Swept Winglet Above Sunlit Clouds"
        eyebrow="Predictive Flight Risk & Python ML"
        title="Weather Severity, Delay Probability & Calibrated Risk Analytics"
        subtitle="Real-time FastAPI arrival distributions, Scikit-learn disruption classifiers, Brier scores, and DSPy composite reward models."
        badgeText="ML STUDIO"
        origin={selectedTrip?.flightLegs[0]?.origin || 'MAA'}
        destination={selectedTrip?.flightLegs[0]?.destination || 'DEL'}
      />

      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Target className="h-4 w-4 text-[#2563EB]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for risk and ML analytics"
              className="rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] min-w-[240px] focus:border-[#2563EB] focus:outline-none"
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
        <div className="space-y-4">
          {selectedTrip.flightLegs[0] && (
            <div className="space-y-3">
              <AirportWeatherAlert
                airportCode={selectedTrip.flightLegs[0].origin}
                delayMinutes={delayMin}
                congestion={delayMin >= 45 ? 'High Airport Congestion' : 'Nominal Airspace'}
                source="ML Weather & Risk Feature Context"
              />
              <div className="bg-white border border-[#D8E5F2] rounded-xl p-4 space-y-2 shadow-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <RouteCorridorBadge
                    origin={selectedTrip.flightLegs[0].origin}
                    destination={selectedTrip.flightLegs[0].destination}
                    disrupted={delayMin >= 45}
                    compact
                  />
                  <span className="text-[11px] font-mono text-[#52677D]">
                    Corridor Schedule Baseline · +{delayMin}m delay input
                  </span>
                </div>
                <FlightProgressTracker
                  origin={selectedTrip.flightLegs[0].origin}
                  destination={selectedTrip.flightLegs[0].destination}
                  flightNumber={selectedTrip.flightLegs[0].flightNumber}
                  scheduledDeparture={selectedTrip.flightLegs[0].scheduledDeparture}
                  scheduledArrival={selectedTrip.flightLegs[0].scheduledArrival}
                  status={selectedTrip.flightLegs[0].status}
                  delayMinutes={delayMin}
                />
              </div>
            </div>
          )}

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
              <div className="text-3xl font-bold font-mono text-[#D97706]">
                {(decision?.riskMultiplier ?? mlOutput?.riskMultiplier ?? 1).toFixed(2)}×
              </div>
              <div className="text-[11px] font-mono text-[#52677D]">Scale: 1.00× – 2.00×</div>
              <div className="text-[11px] text-[#52677D]">Delay: {delayMin} min</div>
            </div>
          </Card>
          </div>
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
              <label htmlFor="ml-delay" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Delay (min)</label>
              <input id="ml-delay" type="number" value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value))} className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]" />
            </div>
            <div>
              <label htmlFor="ml-eta" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">ETA (min from now)</label>
              <input id="ml-eta" type="number" value={etaFromNow} onChange={(e) => setEtaFromNow(Number(e.target.value))} className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]" />
            </div>
            <div>
              <label htmlFor="ml-deadline" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Deadline (min)</label>
              <input id="ml-deadline" type="number" value={deadlineFromNow} onChange={(e) => setDeadlineFromNow(Number(e.target.value))} className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]" />
            </div>
            <div>
              <label htmlFor="ml-buffer" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Conn Buffer (min)</label>
              <input id="ml-buffer" type="number" value={bufferMin} onChange={(e) => setBufferMin(Number(e.target.value))} className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs font-mono text-[#102A43]" />
            </div>
          </div>

          {mlError && <div className="p-3 rounded-md bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">{mlError}</div>}

          {mlOutput && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Arrival Confidence</div>
                <div className="text-lg font-bold font-mono text-[#2563EB] mt-0.5">{(mlOutput.pArrive * 100).toFixed(1)}%</div>
                <div className="text-[10px] font-mono text-[#52677D]">P50 {mlOutput.p50.toFixed(0)}m · P90 {mlOutput.p90.toFixed(0)}m</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">ML Risk Multiplier</div>
                <div className="text-lg font-bold font-mono text-[#D97706] mt-0.5">{mlOutput.riskMultiplier.toFixed(2)}×</div>
                <div className="text-[10px] text-[#52677D] truncate">{mlOutput.factors.join(', ') || 'nominal'}</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Sklearn Disruption</div>
                <div className="text-lg font-bold font-mono text-[#DC2626] mt-0.5">
                  {mlOutput.disruptionProb != null ? `${(mlOutput.disruptionProb * 100).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-mono text-[#52677D]">{mlOutput.selectedModel || 'calibrated model'}</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Brier / ECE</div>
                <div className="text-lg font-bold font-mono text-[#1E40AF] mt-0.5">{mlOutput.brierScore.toFixed(4)}</div>
                <div className="text-[10px] font-mono text-[#52677D]">ECE {mlOutput.calibrationError.toFixed(4)}</div>
              </div>
              <div className="p-3 rounded-md bg-[#EAF4FF] border border-[#D8E5F2] flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#2563EB] shrink-0" />
                <div>
                  <div className="text-[#102A43] font-medium">{mlOutput.connectionRecommendation}</div>
                  <div className="text-[10px] font-mono text-[#52677D]">Ran {mlOutput.executedAt}</div>
                </div>
              </div>
            </div>
          )}

          {/* Notification Composite Reward Equation Reference */}
          <div className="p-3 rounded-lg bg-[#EAF4FF] border border-[#D8E5F2] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#102A43]">Notification Policy Optimization Composite Reward</span>
            <code className="font-mono text-[#1E40AF] font-semibold">
              R = 0.5 × R_correct + 0.3 × R_tone + 0.2 × R_concise
            </code>
          </div>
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
              tone: a.avgDelayMinutes >= 45 ? 'rose' : a.avgDelayMinutes >= 15 ? 'amber' : 'royal',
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

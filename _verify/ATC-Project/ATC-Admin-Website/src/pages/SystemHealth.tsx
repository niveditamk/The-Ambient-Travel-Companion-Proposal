import { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, Database, ExternalLink, Radio, RefreshCw, Server, Sparkles } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { DataTable, type Column } from '../components/ui/DataTable';
import { AviationPageBanner, AviationRadarPanel } from '../components/aviation';
import { api, type ApiHealthResponse, type ApiModelStatus } from '../services/api';

export function SystemHealth() {
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [modelStatus, setModelStatus] = useState<ApiModelStatus | null>(null);
  const [poller, setPoller] = useState<{ activePollers: string[]; count: number } | null>(null);
  const [integrations, setIntegrations] = useState<Awaited<ReturnType<typeof api.getIntegrationsStatus>> | null>(null);
  const [configEntries, setConfigEntries] = useState<Array<{ key: string; value: string }>>([]);
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getAnalyticsOverview>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSystemTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, m, p, integ, cfg, ov] = await Promise.all([
        api.getHealth(),
        api.getModelStatus().catch(() => null),
        api.getPollerStatus().catch(() => null),
        api.getIntegrationsStatus().catch(() => null),
        api.getConfig().catch(() => null),
        api.getAnalyticsOverview().catch(() => null),
      ]);
      setHealth(h);
      setModelStatus(m);
      setPoller(p);
      setIntegrations(integ);
      setAnalytics(ov);
      if (cfg && typeof cfg === 'object') {
        setConfigEntries(
          Object.entries(cfg).map(([key, value]) => ({
            key: key.toUpperCase(),
            value: typeof value === 'object' ? JSON.stringify(value) : String(value),
          }))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to probe backend system telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSystemTelemetry();
  }, [loadSystemTelemetry]);

  const configColumns: Column<{ key: string; value: string }>[] = [
    { key: 'key', header: 'Parameter', render: (r) => <span className="font-mono text-xs font-semibold text-[#2563EB]">{r.key}</span> },
    { key: 'value', header: 'Runtime Value', render: (r) => <span className="font-mono text-xs text-[#102A43] break-all">{r.value}</span> },
  ];

  const subsystems = [
    {
      name: 'Fastify API Server',
      icon: Server,
      status: health?.status === 'healthy' ? ('active' as const) : ('error' as const),
      detail: health ? `v${health.version} · Uptime ${Math.round(health.uptime / 1000)}s` : 'Unreachable',
    },
    {
      name: 'SQLite / Drizzle Engine',
      icon: Database,
      status: health?.database === 'connected' ? ('active' as const) : ('warning' as const),
      detail: analytics ? `${analytics.totals.trips} trips · ${analytics.totals.decisions} decisions` : health?.database || 'Checking',
    },
    {
      name: 'Flight Radar Poller',
      icon: Radio,
      status: poller && poller.count > 0 ? ('active' as const) : ('inactive' as const),
      detail: poller ? `${poller.count} active trip pollers` : 'Status unavailable',
    },
    {
      name: 'SSE Event Bus',
      icon: Activity,
      status: health?.status === 'healthy' ? ('active' as const) : ('inactive' as const),
      detail: 'Real-time channel /api/events/stream',
    },
    {
      name: 'Gemma / Python ML Service',
      icon: Sparkles,
      status: modelStatus?.inference_ready ? ('active' as const) : modelStatus?.server_available ? ('warning' as const) : ('error' as const),
      detail: modelStatus
        ? `${modelStatus.model} (${modelStatus.inference_ready ? 'Inference Ready' : modelStatus.error || 'Model missing'})`
        : 'ML service offline (fallback active)',
    },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/dispatch-research-office.svg"
        imageAlt="Aviation Operations Dispatch Centre Systems"
        eyebrow="Airspace Infrastructure Health"
        title="Control Plane Diagnostics, Radar Pollers & ML Runtime Status"
        subtitle="Live Fastify server uptime, SQLite storage metrics, SSE telemetry streams, external adapters, and Ollama Gemma-2 health."
        badgeText={health?.status === 'healthy' ? 'SYSTEMS NOMINAL' : 'CHECKING'}
        origin="SFO"
        destination="NRT"
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Cpu className="h-4 w-4 text-[#2563EB]" />
            <div>
              <h2 className="text-sm font-semibold text-[#102A43]">Live Infrastructure &amp; Provider Administration</h2>
              <p className="text-xs text-[#52677D]">Real-time health metrics queried from Fastify, SQLite, Poller, and Python FastAPI ML</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/documentation"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#D8E5F2] bg-white text-[#102A43] hover:bg-[#EAF4FF]"
            >
              OpenAPI / Swagger <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <Button size="sm" variant="primary" loading={loading} onClick={() => void loadSystemTelemetry()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Probe All Subsystems
            </Button>
          </div>
        </div>
      </Card>

      {error && <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">{error}</div>}

      {/* Subsystems Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {subsystems.map((sub) => {
          const Icon = sub.icon;
          return (
            <Card key={sub.name} variant="metric">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Icon className="h-4 w-4 text-[#2563EB]" />
                  <StatusIndicator status={sub.status} pulse={sub.status === 'active'} size="sm" />
                </div>
                <div className="text-xs font-semibold text-[#102A43]">{sub.name}</div>
                <div className="text-[11px] font-mono text-[#52677D] leading-snug">{sub.detail}</div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Aviation Operations Telemetry Architecture */}
      <AviationRadarPanel
        title="Aviation Operations Infrastructure & Telemetry Bus"
        subtitle="Real-time health across Fastify control plane, SQLite WAL storage, radar pollers, and ML inference"
        quadrants={[
          { name: 'Fastify API', metric: health?.status === 'healthy' ? 'UP' : 'DOWN', status: health?.status === 'healthy' ? 'ACTIVE' : 'ALERT', angleLabel: 'API' },
          { name: 'SQLite Storage', metric: health?.database === 'connected' ? 'SYNC' : 'WARN', status: health?.database === 'connected' ? 'ACTIVE' : 'ALERT', angleLabel: 'DB' },
          { name: 'Radar Pollers', metric: `${poller?.count ?? 0} ACT`, status: (poller?.count ?? 0) > 0 ? 'ACTIVE' : 'READY', angleLabel: 'POLL' },
          { name: 'Python ML / Gemma', metric: modelStatus?.inference_ready ? 'READY' : 'SIM', status: modelStatus?.inference_ready ? 'ACTIVE' : 'READY', angleLabel: 'ML' },
        ]}
        activeStages={[
          { label: '1. Fastify + Auth', state: health?.status === 'healthy' ? 'done' : 'blocked' },
          { label: '2. SQLite + Worker', state: health?.database === 'connected' ? 'done' : 'blocked' },
          { label: '3. Flight Poller', state: (poller?.count ?? 0) > 0 ? 'active' : 'done' },
          { label: '4. Python ML FastAPI', state: modelStatus?.server_available ? 'done' : 'pending' },
          { label: '5. Ollama Gemma-2', state: modelStatus?.inference_ready ? 'done' : 'pending' },
        ]}
      />

      {/* External Provider Adapters */}
      {integrations && (
        <Card title="External Telemetry & Dispatch Adapters" subtitle={`Execution Safety: ${integrations.dryRunMode ? 'DRY-RUN ENABLED (Safe Sandbox)' : 'LIVE HTTP ENABLED'}`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {Object.entries(integrations.telemetryApis).map(([name, info]) => (
              <div key={name} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between">
                <div>
                  <div className="font-mono font-semibold text-[#102A43] uppercase">{name}</div>
                  <div className="text-[11px] text-[#52677D]">{info.provider}</div>
                </div>
                <Badge variant={info.liveEnabled && info.configured ? 'success' : 'neutral'} size="sm">
                  {info.liveEnabled && info.configured ? 'LIVE HTTP' : 'SIMULATOR'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Runtime Configuration */}
      <Card title="Live Runtime Configuration (/api/config)" noPadding>
        <DataTable columns={configColumns} data={configEntries} keyExtractor={(r) => r.key} emptyMessage="Configuration endpoint unavailable" />
      </Card>
    </div>
  );
}

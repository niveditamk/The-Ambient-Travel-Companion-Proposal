import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, RefreshCw, Send, Sparkles } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { HorizontalComparisonChart } from '../components/ui/Charts';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiNotificationItem } from '../services/api';
import { sseClient } from '../services/sse';

export function NotificationCenter() {
  const { trips, loading: tripsLoading } = useTrips();
  const [tripId, setTripId] = useState('');
  const [channel, setChannel] = useState('IN_APP');
  const [audience, setAudience] = useState('traveller');
  const [recipientOverride, setRecipientOverride] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [notifications, setNotifications] = useState<ApiNotificationItem[]>([]);
  const [providers, setProviders] = useState<{
    dryRunMode: boolean;
    channels: Record<string, { mode: string; configured: boolean; provider?: string; detail?: string }>;
  } | null>(null);
  const [lastComposeMeta, setLastComposeMeta] = useState<{
    generator: string;
    mlFallbackReason: string | null;
    delivery: { channel: string; delivered: boolean; deliveryMode: string; provider: string; externalMessageId?: string; detail: string };
    reward?: { correctness: number; tone: number; concise: number; combined: number; wordCount: number };
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [composing, setComposing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId && trips.length) setTripId(trips[0]!.id);
  }, [tripId, trips]);

  const loadNotifications = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);
    try {
      const [rows, prov] = await Promise.all([
        api.getNotifications(tripId),
        api.getNotificationProviders().catch(() => null),
      ]);
      setNotifications(rows);
      if (prov) setProviders(prov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load notifications');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const unsub = sseClient.subscribe('notification-sent', () => {
      void loadNotifications();
    });
    return () => unsub();
  }, [loadNotifications]);

  const handleCompose = async () => {
    if (!tripId) return;
    setComposing(true);
    setError(null);
    try {
      if (customBody.trim()) {
        const created = await api.sendDirectNotification({
          tripId,
          channel: channel as 'IN_APP' | 'SMS' | 'SLACK' | 'EMAIL',
          recipient: recipientOverride.trim() || (channel === 'SMS' ? '+14155550100' : 'executive@acme.com'),
          subject: 'Manual Dispatch Alert',
          body: customBody.trim(),
        });
        setCustomBody('');
        setLastComposeMeta({
          generator: 'manual-message',
          mlFallbackReason: null,
          delivery: {
            channel: created.channel,
            delivered: created.status === 'SENT',
            deliveryMode: created.channel === 'IN_APP' ? 'IN_APP_SSE_LIVE' : created.status,
            provider: created.channel === 'IN_APP' ? 'ATC SSE + SQLite' : created.channel,
            detail: `Dispatched with status ${created.status}.`,
          },
        });
      } else {
        const res = await api.composeNotification({
          tripId,
          channel,
          audience,
          recipientOverride: recipientOverride.trim() || undefined,
        });
        setLastComposeMeta({
          generator: res.generator,
          mlFallbackReason: res.mlFallbackReason,
          delivery: res.delivery,
          reward: res.reward,
        });
      }
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notification dispatch failed');
    } finally {
      setComposing(false);
    }
  };

  const handleRespond = async (id: string, response: 'CONFIRM_LATE' | 'ASK_LATER' | 'ALL_GOOD') => {
    try {
      await api.respondNotification(id, response);
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record response');
    }
  };

  return (
    <div className="space-y-6">
      {/* Provider Channel Status Strip */}
      {providers && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(providers.channels).map(([ch, info]) => (
            <div key={ch} className="p-3 rounded-lg bg-[#192B40] border border-[#293B50] flex items-center justify-between text-xs">
              <div>
                <div className="font-mono font-semibold text-white">{ch}</div>
                <div className="text-[11px] text-slate-400">{info.provider || info.mode}</div>
              </div>
              <Badge variant={info.configured || info.mode.includes('LIVE') ? 'success' : 'neutral'} size="sm">
                {info.mode}
              </Badge>
            </div>
          ))}
        </div>
      )}

      {/* Composer Card */}
      <Card
        title="4-Step Notification Composer & Omnichannel Dispatch"
        subtitle="Composes notifications with DSPy / fallback templates, scores R = 0.5×R_correct + 0.3×R_tone + 0.2×R_concise, and delivers via SSE/HTTP"
        actions={
          <Button size="sm" variant="secondary" onClick={() => void loadNotifications()} loading={loading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="notif-trip" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Trip
              </label>
              <select
                id="notif-trip"
                value={tripId}
                disabled={tripsLoading}
                onChange={(e) => setTripId(e.target.value)}
                className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100"
              >
                <option value="">Select a trip</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <Select
              label="Channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              options={[
                { value: 'IN_APP', label: 'In-App Live Push (SSE)' },
                { value: 'SMS', label: 'SMS (Twilio / Webhook)' },
                { value: 'SLACK', label: 'Slack Webhook' },
                { value: 'EMAIL', label: 'Corporate Email' },
              ]}
            />

            <Select
              label="Audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              options={[
                { value: 'traveller', label: 'Traveller' },
                { value: 'meeting_attendees', label: 'Meeting Attendees' },
                { value: 'recovery_proposal', label: 'Recovery Proposal' },
                { value: 'heads_up', label: 'Concise Heads-Up' },
              ]}
            />

            <Input
              label={channel === 'SMS' ? 'Recipient Phone (+E.164)' : 'Recipient Override'}
              placeholder={channel === 'SMS' ? '+14155550100' : 'auto from traveller'}
              value={recipientOverride}
              onChange={(e) => setRecipientOverride(e.target.value)}
            />
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <Input
                label="Custom Alert Body (leave blank for DSPy composition)"
                placeholder="Optional custom dispatch text..."
                value={customBody}
                onChange={(e) => setCustomBody(e.target.value)}
              />
            </div>
            <Button variant="primary" size="md" loading={composing} disabled={!tripId} onClick={() => void handleCompose()} leftIcon={<Send className="h-3.5 w-3.5" />}>
              {customBody.trim() ? 'Send Direct Alert' : 'Compose & Dispatch'}
            </Button>
          </div>

          {error && <div className="p-3 rounded-md bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">{error}</div>}
        </div>
      </Card>

      {/* Reward Scoring Breakdown */}
      {lastComposeMeta && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="Last Dispatch Delivery Verification" subtitle={`Generator: ${lastComposeMeta.generator}`}>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Delivery Mode</span>
                <Badge variant={lastComposeMeta.delivery.delivered ? 'success' : 'warning'}>
                  {lastComposeMeta.delivery.deliveryMode}
                </Badge>
              </div>
              <p className="text-slate-200">{lastComposeMeta.delivery.detail}</p>
              {lastComposeMeta.mlFallbackReason && (
                <p className="text-[11px] font-mono text-amber-300">Fallback note: {lastComposeMeta.mlFallbackReason}</p>
              )}
            </div>
          </Card>

          {lastComposeMeta.reward && (
            <Card title="Composite Notification Quality Reward" subtitle={`Combined score R = ${lastComposeMeta.reward.combined.toFixed(3)} (${lastComposeMeta.reward.wordCount} words)`}>
              <HorizontalComparisonChart
                maxOverride={1}
                data={[
                  { label: 'Correctness (0.5×)', value: Number(lastComposeMeta.reward.correctness.toFixed(2)), tone: 'emerald' },
                  { label: 'Tone (0.3×)', value: Number(lastComposeMeta.reward.tone.toFixed(2)), tone: 'sky' },
                  { label: 'Concision (0.2×)', value: Number(lastComposeMeta.reward.concise.toFixed(2)), tone: 'indigo' },
                ]}
              />
            </Card>
          )}
        </div>
      )}

      {/* Dispatched Stream */}
      <Card title={`Dispatched Notifications (${notifications.length})`} subtitle="Interactive traveller confirmations update SQLite status">
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-400">No notifications recorded for this trip yet.</p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.id} className="p-4 rounded-md bg-[#111E30] border border-[#293B50] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="h-3.5 w-3.5 text-[#55A9FF]" />
                    <span className="font-semibold text-white">{n.subject || 'Itinerary Notification'}</span>
                    <Badge variant="info" size="sm">{n.channel}</Badge>
                    <Badge variant={n.status === 'SENT' ? 'success' : 'neutral'} size="sm">{n.status}</Badge>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {n.createdAt ? new Date(n.createdAt).toLocaleString() : '—'}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{n.body}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#16263A]">
                  <span className="font-mono text-[11px] text-slate-400">
                    Recipient: {n.recipient}
                  </span>
                  {n.response ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3 mr-1 inline" /> Response: {n.response}
                    </Badge>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => void handleRespond(n.id, 'CONFIRM_LATE')}>
                        Confirm Late
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleRespond(n.id, 'ASK_LATER')}>
                        Ask Later
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleRespond(n.id, 'ALL_GOOD')}>
                        <Sparkles className="h-3 w-3 mr-1 inline" /> All Good
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

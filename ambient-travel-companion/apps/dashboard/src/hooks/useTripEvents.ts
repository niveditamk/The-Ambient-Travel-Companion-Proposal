import { useState, useEffect } from 'react';
import { sseClient, SSEMessage } from '../services/sse';

export interface TripEventItem {
  id: string;
  type: 'info' | 'warning' | 'danger' | 'success' | 'decision' | 'agent';
  title: string;
  timestamp: string;
  description: string;
  badge?: string;
  metadata?: Record<string, any>;
}

export const INITIAL_EVENTS: TripEventItem[] = [
  {
    id: 'evt-101',
    type: 'danger',
    title: 'Severe Departure Inbound Delay Detected',
    timestamp: '16:28:12 UTC',
    description: 'United Flight UA 412 inbound aircraft N782UA held on tarmac at SFO. Delay projected at +78 min.',
    badge: 'FLIGHT_RADAR',
    metadata: { delayMinutes: 78, origin: 'SFO' },
  },
  {
    id: 'evt-102',
    type: 'agent',
    title: 'Time Agent & Connection Swarm Triggered',
    timestamp: '16:28:15 UTC',
    description: 'Autonomous agents evaluated tight 45min transfer at Chicago O\'Hare (ORD). P(Miss Connection) rose to 82.4%.',
    badge: 'AGENT_SWARM',
    metadata: { pMiss: 0.824 },
  },
  {
    id: 'evt-103',
    type: 'warning',
    title: 'Impact Agent Flagged High-Stakes Meeting Risk',
    timestamp: '16:28:19 UTC',
    description: 'Executive Board Dinner ($12M strategic commitment) at Manhattan Club will be missed under default routing.',
    badge: 'IMPACT_EVAL',
    metadata: { meetingId: 'meet-201', priority: 'CRITICAL' },
  },
  {
    id: 'evt-104',
    type: 'decision',
    title: 'Autonomous Recovery Plan Generated (Plan B - JFK Direct)',
    timestamp: '16:28:24 UTC',
    description: 'Re-routing proposed: AA 174 non-stop SFO → JFK departing 10:15 PST. Arrives 18:40 EST. Probability on-time: 91.2%.',
    badge: 'RECOVERY_PLAN',
    metadata: { action: 'AUTONOMOUS_REROUTE', confidence: 0.94 },
  },
  {
    id: 'evt-105',
    type: 'success',
    title: 'Executive Push Notification Dispatched to Slack & SMS',
    timestamp: '16:28:30 UTC',
    description: 'Dispatched 1-click approval prompt to Elena Rostova. Awaiting confirmation or auto-execute in 5m.',
    badge: 'DISPATCH',
    metadata: { channel: 'SLACK_VIP' },
  },
];

export function useTripEvents(tripId?: string) {
  const [events, setEvents] = useState<TripEventItem[]>(INITIAL_EVENTS);
  const [isConnected, setIsConnected] = useState<boolean>(true);

  useEffect(() => {
    // Subscribe to SSE events
    const unsubscribe = sseClient.subscribe('*', (msg: SSEMessage) => {
      const newEvent: TripEventItem = {
        id: msg.id || String(Date.now()),
        type: msg.event === 'disruption' ? 'danger' : msg.event === 'decision' ? 'decision' : 'info',
        title: msg.data?.title || `Event: ${msg.event}`,
        timestamp: new Date(msg.timestamp || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        description: typeof msg.data === 'string' ? msg.data : msg.data?.description || JSON.stringify(msg.data),
        badge: msg.event.toUpperCase(),
        metadata: typeof msg.data === 'object' ? msg.data : undefined,
      };

      setEvents((prev) => [newEvent, ...prev].slice(0, 50));
    });

    const unsubConn = sseClient.subscribe('connection', () => {
      setIsConnected(true);
    });

    return () => {
      unsubscribe();
      unsubConn();
    };
  }, [tripId]);

  const addManualEvent = (event: Omit<TripEventItem, 'id' | 'timestamp'>) => {
    const created: TripEventItem = {
      ...event,
      id: `evt-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
    setEvents((prev) => [created, ...prev]);
  };

  return {
    events,
    isConnected,
    addManualEvent,
  };
}

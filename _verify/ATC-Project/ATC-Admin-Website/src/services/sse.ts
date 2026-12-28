import { BACKEND_ORIGIN } from './api';

export type SSEEventType =
  | 'flight-status'
  | 'agent-update'
  | 'decision'
  | 'disruption'
  | 'recovery-plan'
  | 'initial-status'
  | 'ping';

export interface SSEMessage<T = any> {
  id: string;
  event: SSEEventType | string;
  data: T;
  timestamp: string;
}

export type SSECallback<T = any> = (message: SSEMessage<T>) => void;

class SSEClient {
  private eventSource: EventSource | null = null;
  private listeners: Map<string, Set<SSECallback>> = new Map();
  private reconnectTimeout: any = null;
  private retryDelay = 2000;
  private maxRetryDelay = 30000;
  private isConnecting = false;
  private url = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/api/sse/flight-status` : '/api/sse/flight-status';

  constructor() {
    this.listeners.set('*', new Set());
  }

  public connect(customUrl?: string) {
    if (customUrl) this.url = customUrl;
    if (this.eventSource && this.eventSource.readyState === EventSource.OPEN) {
      return;
    }
    if (this.isConnecting) return;

    this.isConnecting = true;
    try {
      this.eventSource = new EventSource(this.url, { withCredentials: true });

      this.eventSource.onopen = () => {
        this.isConnecting = false;
        this.retryDelay = 2000;
        this.emit('connection', {
          id: String(Date.now()),
          event: 'connection',
          data: { status: 'connected' },
          timestamp: new Date().toISOString(),
        });
      };

      const dispatchNamed = (eventName: string, rawData: string) => {
        try {
          const parsed = JSON.parse(rawData);
          const message: SSEMessage = {
            id: parsed.id || String(Date.now()),
            event: eventName,
            data: parsed.data || parsed,
            timestamp: parsed.timestamp || new Date().toISOString(),
          };
          this.emit(eventName, message);
          this.emit('*', message);
        } catch {
          const rawMessage: SSEMessage = {
            id: String(Date.now()),
            event: eventName,
            data: rawData,
            timestamp: new Date().toISOString(),
          };
          this.emit(eventName, rawMessage);
          this.emit('*', rawMessage);
        }
      };

      for (const named of ['notification-sent', 'flight-status-update', 'new-event', 'initial-status', 'location-update']) {
        this.eventSource.addEventListener(named, (ev) => {
          dispatchNamed(named, (ev as MessageEvent).data);
        });
      }

      this.eventSource.onmessage = (event) => {
        dispatchNamed('message', event.data);
      };

      this.eventSource.onerror = () => {
        this.isConnecting = false;
        this.cleanup();
        this.scheduleReconnect();
      };
    } catch {
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      this.retryDelay = Math.min(this.retryDelay * 1.5, this.maxRetryDelay);
      this.connect();
    }, this.retryDelay);
  }

  private cleanup() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  public subscribe<T = any>(event: string, callback: SSECallback<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    // Auto-connect if not already running
    if (!this.eventSource) {
      this.connect();
    }

    return () => {
      const set = this.listeners.get(event);
      if (set) {
        set.delete(callback);
      }
    };
  }

  private emit(event: string, message: SSEMessage) {
    const specificListeners = this.listeners.get(event);
    if (specificListeners) {
      specificListeners.forEach((cb) => {
        try {
          cb(message);
        } catch (e) {
          console.error(`Error in SSE listener for "${event}":`, e);
        }
      });
    }

    if (event !== '*') {
      const wildcardListeners = this.listeners.get('*');
      if (wildcardListeners) {
        wildcardListeners.forEach((cb) => {
          try {
            cb(message);
          } catch (e) {
            console.error('Error in SSE wildcard listener:', e);
          }
        });
      }
    }
  }

  public disconnect() {
    this.isConnecting = false;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.cleanup();
  }
}

export const sseClient = new SSEClient();

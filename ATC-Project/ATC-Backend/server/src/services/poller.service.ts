/**
 * Flight Status Poller Service
 * Monitors registered flights and emits events on material changes
 */

import { getFlightStatus, type FlightStatusResult } from './flight-mock.service.js';

interface ActivePoller {
  tripId: string;
  flightNumbers: string[];
  intervalId: ReturnType<typeof setInterval>;
  lastStatus: Record<string, FlightStatusResult>;
  pollCount: number;
  startedAt: Date;
}

export interface FlightEvent {
  type: string;
  tripId: string;
  flightNumber: string;
  data: FlightStatusResult;
  previousData?: FlightStatusResult;
  timestamp: string;
}

export type EventCallback = (event: FlightEvent) => void;

export class FlightPoller {
  private activePollers = new Map<string, ActivePoller>();
  private pollIntervalMs: number;
  private onEvent?: EventCallback;

  constructor(options?: { pollIntervalMs?: number; onEvent?: EventCallback }) {
    this.pollIntervalMs = options?.pollIntervalMs ?? 120000;
    this.onEvent = options?.onEvent;
  }

  start(tripId: string, flightNumbers: string[]): void {
    if (this.activePollers.has(tripId)) {
      console.log(`[Poller] Already monitoring trip ${tripId}`);
      return;
    }

    console.log(`[Poller] Starting monitoring for trip ${tripId}, flights: ${flightNumbers.join(', ')}`);

    // Initial poll immediately
    this.pollFlightStatuses(tripId, flightNumbers);

    const intervalId = setInterval(() => {
      this.pollFlightStatuses(tripId, flightNumbers);
    }, this.pollIntervalMs);

    this.activePollers.set(tripId, {
      tripId,
      flightNumbers,
      intervalId,
      lastStatus: {},
      pollCount: 0,
      startedAt: new Date(),
    });
  }

  stop(tripId: string): void {
    const poller = this.activePollers.get(tripId);
    if (poller) {
      clearInterval(poller.intervalId);
      this.activePollers.delete(tripId);
      console.log(`[Poller] Stopped monitoring trip ${tripId} after ${poller.pollCount} polls`);
    }
  }

  stopAll(): void {
    for (const [tripId] of this.activePollers) {
      this.stop(tripId);
    }
    console.log('[Poller] All monitoring stopped');
  }

  getActiveTrips(): string[] {
    return Array.from(this.activePollers.keys());
  }

  getPollerStats(tripId: string): { pollCount: number; startedAt: Date; flights: string[] } | null {
    const poller = this.activePollers.get(tripId);
    if (!poller) return null;
    return {
      pollCount: poller.pollCount,
      startedAt: poller.startedAt,
      flights: poller.flightNumbers,
    };
  }

  private async pollFlightStatuses(tripId: string, flightNumbers: string[]): Promise<void> {
    const poller = this.activePollers.get(tripId);
    if (!poller) return;

    poller.pollCount++;
    const timestamp = new Date().toISOString();

    for (const flightNumber of flightNumbers) {
      try {
        const currentStatus = getFlightStatus(flightNumber);
        const previousStatus = poller.lastStatus[flightNumber];
        const events: FlightEvent[] = [];

        if (previousStatus) {
          // Detect material delay change (≥15 min difference)
          const delayDelta = Math.abs(
            (currentStatus.delayMinutes ?? 0) - (previousStatus.delayMinutes ?? 0),
          );
          if (delayDelta >= 15) {
            events.push({
              type: 'FLIGHT_DELAY_DETECTED',
              tripId,
              flightNumber,
              data: currentStatus,
              previousData: previousStatus,
              timestamp,
            });
          }

          // Detect status change
          if (currentStatus.currentStatus !== previousStatus.currentStatus) {
            events.push({
              type: 'FLIGHT_STATUS_CHANGED',
              tripId,
              flightNumber,
              data: currentStatus,
              previousData: previousStatus,
              timestamp,
            });

            if (currentStatus.currentStatus === 'CANCELLED') {
              events.push({
                type: 'FLIGHT_CANCELLED',
                tripId,
                flightNumber,
                data: currentStatus,
                previousData: previousStatus,
                timestamp,
              });
            }
          }

          // Detect gate change
          if (currentStatus.gate && currentStatus.gate !== previousStatus.gate) {
            events.push({
              type: 'GATE_CHANGED',
              tripId,
              flightNumber,
              data: currentStatus,
              previousData: previousStatus,
              timestamp,
            });
          }
        } else {
          // Initial status — always emit
          events.push({
            type: 'FLIGHT_STATUS_CHANGED',
            tripId,
            flightNumber,
            data: currentStatus,
            timestamp,
          });
        }

        poller.lastStatus[flightNumber] = currentStatus;

        // Emit all detected events
        for (const event of events) {
          console.log(
            `[Poller] ${event.type} for ${flightNumber} on trip ${tripId} ` +
            `(delay: ${currentStatus.delayMinutes}min, status: ${currentStatus.currentStatus})`,
          );
          this.onEvent?.(event);
        }
      } catch (error) {
        console.error(`[Poller] Error polling ${flightNumber} on trip ${tripId}:`, error);
      }
    }
  }
}

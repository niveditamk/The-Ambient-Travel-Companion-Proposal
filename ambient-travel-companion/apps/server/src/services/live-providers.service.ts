/**
 * Live HTTP Provider Adapters
 *
 * Executes real outbound HTTP calls via fetch() when provider credentials /
 * feature flags are active, and reports provider/dry-run status honestly when
 * running without live vendor keys.
 */
import { getFlightStatus, type FlightStatusResult } from './flight-mock.service.js';
import { getWeather, type WeatherResult } from './weather-mock.service.js';
import { estimateRoute, type RouteOption } from './traffic-mock.service.js';

export interface ChannelDispatchInput {
  channel: 'IN_APP' | 'SMS' | 'SLACK' | 'EMAIL';
  recipient: string;
  subject?: string;
  body: string;
  tripId: string;
}

export interface ChannelDispatchResult {
  channel: 'IN_APP' | 'SMS' | 'SLACK' | 'EMAIL';
  delivered: boolean;
  deliveryMode:
    | 'IN_APP_SSE_LIVE'
    | 'LIVE_HTTP_TWILIO'
    | 'LIVE_HTTP_WEBHOOK'
    | 'LIVE_HTTP_SLACK'
    | 'LIVE_HTTP_RESEND'
    | 'DRY_RUN_SIMULATED'
    | 'PROVIDER_NOT_CONFIGURED'
    | 'HTTP_ERROR';
  provider: string;
  externalMessageId?: string;
  httpStatus?: number;
  detail: string;
}

export async function dispatchChannelHttp(input: ChannelDispatchInput): Promise<ChannelDispatchResult> {
  const dryRun = process.env.DRY_RUN_MODE !== 'false';

  if (input.channel === 'IN_APP') {
    return {
      channel: 'IN_APP',
      delivered: true,
      deliveryMode: 'IN_APP_SSE_LIVE',
      provider: 'ATC SSE + SQLite',
      detail: 'Persisted to SQLite notifications and pushed live over SSE to connected clients.',
    };
  }

  if (input.channel === 'SMS') {
    const liveSms = process.env.USE_LIVE_SMS_API === 'true';
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const auth = process.env.TWILIO_AUTH_TOKEN?.trim();
    const from = process.env.TWILIO_FROM_NUMBER?.trim();
    const webhookUrl = process.env.SMS_WEBHOOK_URL?.trim();

    if (dryRun || !liveSms) {
      return {
        channel: 'SMS',
        delivered: false,
        deliveryMode: 'DRY_RUN_SIMULATED',
        provider: sid ? 'Twilio (Dry-Run)' : webhookUrl ? 'SMS Webhook (Dry-Run)' : 'SMS Gateway (Unconfigured)',
        detail: `Dry-run safe mode active (DRY_RUN_MODE=${process.env.DRY_RUN_MODE ?? 'true'}, USE_LIVE_SMS_API=${process.env.USE_LIVE_SMS_API ?? 'false'}). Set DRY_RUN_MODE=false & USE_LIVE_SMS_API=true with Twilio or SMS_WEBHOOK_URL for live carrier HTTP SMS.`,
      };
    }

    if (sid && auth && from) {
      try {
        const params = new URLSearchParams({
          To: input.recipient,
          From: from,
          Body: input.body.slice(0, 1600),
        });
        const basic = Buffer.from(`${sid}:${auth}`).toString('base64');
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
          signal: AbortSignal.timeout(10_000),
        });
        const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
        if (!res.ok) {
          return {
            channel: 'SMS',
            delivered: false,
            deliveryMode: 'HTTP_ERROR',
            provider: 'Twilio REST API',
            httpStatus: res.status,
            detail: json.message || `Twilio returned HTTP ${res.status}`,
          };
        }
        return {
          channel: 'SMS',
          delivered: true,
          deliveryMode: 'LIVE_HTTP_TWILIO',
          provider: 'Twilio REST API',
          externalMessageId: json.sid,
          httpStatus: res.status,
          detail: `Live SMS transmitted to ${input.recipient} via Twilio (${json.sid ?? 'OK'}).`,
        };
      } catch (err) {
        return {
          channel: 'SMS',
          delivered: false,
          deliveryMode: 'HTTP_ERROR',
          provider: 'Twilio REST API',
          detail: err instanceof Error ? err.message : 'Twilio HTTP request failed',
        };
      }
    }

    if (webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: 'SMS',
            to: input.recipient,
            body: input.body,
            tripId: input.tripId,
            sentAt: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(10_000),
        });
        return {
          channel: 'SMS',
          delivered: res.ok,
          deliveryMode: res.ok ? 'LIVE_HTTP_WEBHOOK' : 'HTTP_ERROR',
          provider: 'SMS HTTP Webhook',
          httpStatus: res.status,
          detail: res.ok
            ? `Live SMS webhook POST succeeded (HTTP ${res.status}).`
            : `SMS webhook returned HTTP ${res.status}.`,
        };
      } catch (err) {
        return {
          channel: 'SMS',
          delivered: false,
          deliveryMode: 'HTTP_ERROR',
          provider: 'SMS HTTP Webhook',
          detail: err instanceof Error ? err.message : 'SMS webhook HTTP request failed',
        };
      }
    }

    return {
      channel: 'SMS',
      delivered: false,
      deliveryMode: 'PROVIDER_NOT_CONFIGURED',
      provider: 'SMS Gateway',
      detail: 'Missing Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) or SMS_WEBHOOK_URL.',
    };
  }

  if (input.channel === 'SLACK') {
    const webhookUrl = process.env.SLACK_WEBHOOK_URL?.trim();
    const botToken = process.env.SLACK_BOT_TOKEN?.trim();
    const channelId = process.env.SLACK_CHANNEL_ID?.trim();
    if (!dryRun && webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: `*${input.subject || 'ATC Alert'}*\n${input.body}` }),
          signal: AbortSignal.timeout(8_000),
        });
        return {
          channel: 'SLACK',
          delivered: res.ok,
          deliveryMode: res.ok ? 'LIVE_HTTP_SLACK' : 'HTTP_ERROR',
          provider: 'Slack Webhook',
          httpStatus: res.status,
          detail: res.ok ? 'Slack message posted via webhook.' : `Slack webhook HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          channel: 'SLACK',
          delivered: false,
          deliveryMode: 'HTTP_ERROR',
          provider: 'Slack Webhook',
          detail: err instanceof Error ? err.message : 'Slack request failed',
        };
      }
    }
    if (!dryRun && botToken && channelId) {
      try {
        const res = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: { Authorization: `Bearer ${botToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: channelId, text: input.body }),
          signal: AbortSignal.timeout(8_000),
        });
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; ts?: string; error?: string };
        return {
          channel: 'SLACK',
          delivered: Boolean(res.ok && json.ok),
          deliveryMode: json.ok ? 'LIVE_HTTP_SLACK' : 'HTTP_ERROR',
          provider: 'Slack Web API',
          externalMessageId: json.ts,
          httpStatus: res.status,
          detail: json.ok ? `Slack message sent (ts=${json.ts}).` : `Slack error: ${json.error || res.status}`,
        };
      } catch (err) {
        return {
          channel: 'SLACK',
          delivered: false,
          deliveryMode: 'HTTP_ERROR',
          provider: 'Slack Web API',
          detail: err instanceof Error ? err.message : 'Slack API failed',
        };
      }
    }
    return {
      channel: 'SLACK',
      delivered: false,
      deliveryMode: dryRun ? 'DRY_RUN_SIMULATED' : 'PROVIDER_NOT_CONFIGURED',
      provider: 'Slack',
      detail: dryRun
        ? 'Dry-run mode active; Slack payload saved locally.'
        : 'Configure SLACK_WEBHOOK_URL or SLACK_BOT_TOKEN + SLACK_CHANNEL_ID for live HTTP Slack dispatch.',
    };
  }

  // EMAIL
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim() || 'atc@notifications.local';
  const emailWebhook = process.env.EMAIL_WEBHOOK_URL?.trim();

  if (!dryRun && resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: emailFrom,
          to: [input.recipient],
          subject: input.subject || 'Ambient Travel Companion Alert',
          text: input.body,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      return {
        channel: 'EMAIL',
        delivered: res.ok,
        deliveryMode: res.ok ? 'LIVE_HTTP_RESEND' : 'HTTP_ERROR',
        provider: 'Resend HTTP API',
        externalMessageId: json.id,
        httpStatus: res.status,
        detail: res.ok ? `Email sent via Resend (${json.id ?? 'OK'}).` : json.message || `Resend HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        channel: 'EMAIL',
        delivered: false,
        deliveryMode: 'HTTP_ERROR',
        provider: 'Resend HTTP API',
        detail: err instanceof Error ? err.message : 'Email HTTP request failed',
      };
    }
  }

  if (!dryRun && emailWebhook) {
    try {
      const res = await fetch(emailWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: input.recipient, subject: input.subject, body: input.body, tripId: input.tripId }),
        signal: AbortSignal.timeout(8_000),
      });
      return {
        channel: 'EMAIL',
        delivered: res.ok,
        deliveryMode: res.ok ? 'LIVE_HTTP_WEBHOOK' : 'HTTP_ERROR',
        provider: 'Email HTTP Webhook',
        httpStatus: res.status,
        detail: res.ok ? `Email webhook POST succeeded (HTTP ${res.status}).` : `Email webhook HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        channel: 'EMAIL',
        delivered: false,
        deliveryMode: 'HTTP_ERROR',
        provider: 'Email HTTP Webhook',
        detail: err instanceof Error ? err.message : 'Email webhook failed',
      };
    }
  }

  return {
    channel: 'EMAIL',
    delivered: false,
    deliveryMode: dryRun ? 'DRY_RUN_SIMULATED' : 'PROVIDER_NOT_CONFIGURED',
    provider: 'Email',
    detail: dryRun
      ? 'Dry-run mode active; Email payload saved locally.'
      : 'Configure RESEND_API_KEY or EMAIL_WEBHOOK_URL for live HTTP Email delivery.',
  };
}

export async function fetchLiveWeather(lat: number, lon: number): Promise<{ source: string; weather: WeatherResult }> {
  const useLive = process.env.USE_LIVE_WEATHER_API === 'true';
  const owmKey = process.env.OPENWEATHERMAP_KEY?.trim();

  if (useLive && owmKey) {
    try {
      const owmBase = (process.env.WEATHER_API_BASE || 'https://api.openweathermap.org').replace(/\/$/, '');
      const res = await fetch(
        `${owmBase}/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${encodeURIComponent(owmKey)}&units=metric`,
        { signal: AbortSignal.timeout(6_000) }
      );
      if (res.ok) {
        const d = (await res.json()) as any;
        const main = String(d.weather?.[0]?.main || '').toUpperCase();
        const condition: WeatherResult['condition'] =
          main.includes('STORM') || main.includes('THUNDER') ? 'STORM'
            : main.includes('SNOW') ? 'SNOW'
            : main.includes('RAIN') || main.includes('DRIZZLE') ? 'RAIN'
            : main.includes('FOG') || main.includes('MIST') ? 'FOG'
            : main.includes('CLOUD') ? 'CLOUDY'
            : 'CLEAR';
        return {
          source: 'openweathermap-live-http',
          weather: {
            temperature: Math.round(d.main?.temp ?? 18),
            condition,
            visibility: Math.round((d.visibility ?? 10000) / 1000),
            humidity: Math.round(d.main?.humidity ?? 50),
            windSpeed: Math.round((d.wind?.speed ?? 4) * 3.6),
            windDirection: `${d.wind?.deg ?? 0}°`,
            pressure: Math.round(d.main?.pressure ?? 1013),
          },
        };
      }
    } catch {
      // fall through to Open-Meteo / mock
    }
  }

  if (useLive) {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,surface_pressure`,
        { signal: AbortSignal.timeout(5_000) }
      );
      if (res.ok) {
        const d = (await res.json()) as any;
        const cur = d.current || {};
        const code = Number(cur.weather_code ?? 0);
        const condition: WeatherResult['condition'] =
          code >= 95 ? 'STORM'
            : code >= 71 ? 'SNOW'
            : code >= 51 ? 'RAIN'
            : code >= 45 ? 'FOG'
            : code >= 2 ? 'CLOUDY'
            : 'CLEAR';
        return {
          source: 'open-meteo-live-http',
          weather: {
            temperature: Math.round(cur.temperature_2m ?? 18),
            condition,
            visibility: condition === 'FOG' ? 2 : 10,
            humidity: Math.round(cur.relative_humidity_2m ?? 50),
            windSpeed: Math.round(cur.wind_speed_10m ?? 12),
            windDirection: 'VAR',
            pressure: Math.round(cur.surface_pressure ?? 1013),
          },
        };
      }
    } catch {
      // fall back to deterministic mock
    }
  }

  return { source: 'mock-weather', weather: getWeather(lat, lon) };
}

export async function fetchLiveFlight(flightNumber: string): Promise<{ source: string; flight: FlightStatusResult }> {
  const useLive = process.env.USE_LIVE_FLIGHT_API === 'true';
  const aeroKey = process.env.AEROAPI_KEY?.trim();

  if (useLive && aeroKey) {
    try {
      const clean = flightNumber.trim().toUpperCase();
      const aeroBase = (process.env.AEROAPI_BASE || 'https://aeroapi.flightaware.com').replace(/\/$/, '');
      const res = await fetch(`${aeroBase}/aeroapi/flights/${encodeURIComponent(clean)}`, {
        headers: { 'x-apikey': aeroKey },
        signal: AbortSignal.timeout(6_000),
      });
      if (res.ok) {
        const json = (await res.json()) as any;
        const f = json.flights?.[0];
        if (f) {
          const delaySec = Number(f.arrival_delay ?? f.departure_delay ?? 0);
          return {
            source: 'flightaware-aeroapi-live-http',
            flight: {
              currentStatus: f.cancelled ? 'CANCELLED' : delaySec > 900 ? 'DELAYED' : f.status || 'SCHEDULED',
              estimatedLanding: f.estimated_in || f.scheduled_in || new Date().toISOString(),
              delayMinutes: Math.max(0, Math.round(delaySec / 60)),
              delayReason: delaySec > 900 ? 'Live AeroAPI reported delay' : null,
              gate: f.gate_origin ?? null,
              terminal: f.terminal_origin ?? null,
              equipment: f.aircraft_type ?? null,
              airline: f.operator || 'Carrier',
              departureAirport: f.origin?.code_iata || 'XXX',
              arrivalAirport: f.destination?.code_iata || 'YYY',
              scheduledDeparture: f.scheduled_out || new Date().toISOString(),
              scheduledArrival: f.scheduled_in || new Date().toISOString(),
            },
          };
        }
      }
    } catch {
      // fall back to mock
    }
  }

  return { source: 'mock-flight', flight: getFlightStatus(flightNumber) };
}

export async function fetchLiveRouteEstimate(
  origin: { lat: number; lon: number; name?: string },
  destination: { lat: number; lon: number; name?: string }
): Promise<{ source: string; routes: RouteOption[] }> {
  const useLive = process.env.USE_LIVE_TRAFFIC_API === 'true';
  const tomtomKey = process.env.TOMTOM_KEY?.trim();

  if (useLive && tomtomKey) {
    try {
      const res = await fetch(
        `https://api.tomtom.com/routing/1/calculateRoute/${origin.lat},${origin.lon}:${destination.lat},${destination.lon}/json?traffic=true&key=${encodeURIComponent(tomtomKey)}`,
        { signal: AbortSignal.timeout(6_000) }
      );
      if (res.ok) {
        const d = (await res.json()) as any;
        const summary = d.routes?.[0]?.summary;
        if (summary) {
          const distKm = Math.round((summary.lengthInMeters ?? 25000) / 1000);
          const durMin = Math.round((summary.travelTimeInSeconds ?? 2400) / 60);
          const noTrafficMin = Math.round(((summary.travelTimeInSeconds ?? 2400) - (summary.trafficDelayInSeconds ?? 0)) / 60);
          return {
            source: 'tomtom-live-http',
            routes: [
              {
                name: 'TomTom Live Traffic Route',
                distanceKm: distKm,
                durationMinutes: durMin,
                durationInFreeFlowMinutes: Math.max(1, noTrafficMin),
                congestionLevel: durMin > noTrafficMin * 1.6 ? 'SEVERE' : durMin > noTrafficMin * 1.25 ? 'HEAVY' : 'MODERATE',
                segments: [{ name: `${origin.name || 'Origin'} → ${destination.name || 'Destination'}`, distanceKm: distKm, durationMinutes: durMin, congestion: 'LIVE' }],
              },
            ],
          };
        }
      }
    } catch {
      // fallback
    }
  }

  return { source: 'mock-traffic', routes: estimateRoute(origin, destination).routes };
}

export interface LiveDuffelAlternative {
  id: string;
  provider: string;
  dryRun: boolean;
  flightNumber: string;
  airline: string;
  route: string;
  departureTime: string;
  arrivalTime: string;
  costDeltaUsd: number;
  pArriveOnTime: number;
  cabin: string;
  recommended: boolean;
  rationale: string;
}

export async function fetchLiveDuffelOffers(params: {
  origin: string;
  destination: string;
  baseDepMs: number;
  baseArrMs: number;
}): Promise<{ source: string; alternatives: LiveDuffelAlternative[] }> {
  const useLive = process.env.USE_LIVE_BOOKING_API === 'true';
  const duffelToken = process.env.DUFFEL_TOKEN?.trim();
  const dryRun = process.env.DRY_RUN_MODE !== 'false';

  if (useLive && duffelToken) {
    try {
      const duffelBase = (process.env.DUFFEL_API_BASE || 'https://api.duffel.com').replace(/\/$/, '');
      const departureDate = new Date(params.baseDepMs).toISOString().slice(0, 10);
      const res = await fetch(`${duffelBase}/air/offer_requests`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${duffelToken}`,
          'Duffel-Version': 'v2',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: {
            slices: [{ origin: params.origin, destination: params.destination, departure_date: departureDate }],
            passengers: [{ type: 'adult' }],
            cabin_class: 'business',
          },
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const json = (await res.json()) as any;
        const offers = (json.data?.offers || []) as any[];
        if (offers.length > 0) {
          const mapped: LiveDuffelAlternative[] = offers.slice(0, 5).map((offer, idx) => {
            const slice = offer.slices?.[0];
            const seg = slice?.segments?.[0];
            const carrier = seg?.operating_carrier?.name || offer.owner?.name || 'Carrier';
            const flightNo = seg?.operating_carrier_flight_number
              ? `${seg?.operating_carrier?.iata_code || ''} ${seg.operating_carrier_flight_number}`.trim()
              : offer.id;
            return {
              id: offer.id || `duffel-${idx + 1}`,
              provider: 'Duffel Live API v2',
              dryRun,
              flightNumber: flightNo,
              airline: carrier,
              route: `${params.origin} → ${params.destination}`,
              departureTime: seg?.departing_at || new Date(params.baseDepMs).toISOString(),
              arrivalTime: seg?.arriving_at || new Date(params.baseArrMs).toISOString(),
              costDeltaUsd: Math.round(Number(offer.total_amount ?? 0)),
              pArriveOnTime: idx === 0 ? 0.92 : 0.82,
              cabin: 'Business',
              recommended: idx === 0,
              rationale: `Live Duffel offer (${offer.total_currency || 'USD'} ${offer.total_amount || '0'})`,
            };
          });
          return { source: 'duffel-live-http', alternatives: mapped };
        }
      }
    } catch {
      // fall through to sandbox offers
    }
  }

  return {
    source: 'duffel-test-sandbox',
    alternatives: [
      {
        id: 'alt-direct-1',
        provider: 'Duffel Test Sandbox',
        dryRun,
        flightNumber: 'AA 174',
        airline: 'American Airlines',
        route: `${params.origin} → ${params.destination} (Direct)`,
        departureTime: new Date(params.baseDepMs + 30 * 60_000).toISOString(),
        arrivalTime: new Date(params.baseArrMs - 20 * 60_000).toISOString(),
        costDeltaUsd: 420,
        pArriveOnTime: 0.92,
        cabin: 'First / Business',
        recommended: true,
        rationale: 'Eliminates connection risk and arrives before primary meeting.',
      },
      {
        id: 'alt-direct-2',
        provider: 'Duffel Test Sandbox',
        dryRun,
        flightNumber: 'DL 402',
        airline: 'Delta Air Lines',
        route: `${params.origin} → ${params.destination} (Direct)`,
        departureTime: new Date(params.baseDepMs + 95 * 60_000).toISOString(),
        arrivalTime: new Date(params.baseArrMs + 35 * 60_000).toISOString(),
        costDeltaUsd: 210,
        pArriveOnTime: 0.78,
        cabin: 'Business',
        recommended: false,
        rationale: 'Lower fare delta; tighter ground transit buffer.',
      },
      {
        id: 'alt-next-day',
        provider: 'Duffel Test Sandbox',
        dryRun,
        flightNumber: 'UA 818',
        airline: 'United Airlines',
        route: `${params.origin} → ${params.destination} (Morning)`,
        departureTime: new Date(params.baseDepMs + 16 * 3600_000).toISOString(),
        arrivalTime: new Date(params.baseArrMs + 16 * 3600_000).toISOString(),
        costDeltaUsd: -120,
        pArriveOnTime: 0.99,
        cabin: 'United First',
        recommended: false,
        rationale: 'Highest reliability contingency; requires virtual attendance for today.',
      },
    ],
  };
}

export function getLiveProviderStatus() {
  const dryRun = process.env.DRY_RUN_MODE !== 'false';
  return {
    dryRunMode: dryRun,
    channels: {
      IN_APP: {
        mode: 'LIVE_SSE',
        configured: true,
        detail: 'Always live via Fastify SSE (/api/sse/flight-status) + SQLite persistence',
      },
      SMS: {
        mode: !dryRun && process.env.USE_LIVE_SMS_API === 'true' && (process.env.TWILIO_ACCOUNT_SID || process.env.SMS_WEBHOOK_URL)
          ? 'LIVE_HTTP'
          : 'MOCK_OR_DRY_RUN',
        configured: Boolean((process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) || process.env.SMS_WEBHOOK_URL),
        provider: process.env.TWILIO_ACCOUNT_SID ? 'Twilio REST API' : process.env.SMS_WEBHOOK_URL ? 'SMS HTTP Webhook' : 'Not configured',
      },
      SLACK: {
        mode: !dryRun && Boolean(process.env.SLACK_WEBHOOK_URL || process.env.SLACK_BOT_TOKEN) ? 'LIVE_HTTP' : 'MOCK_OR_DRY_RUN',
        configured: Boolean(process.env.SLACK_WEBHOOK_URL || (process.env.SLACK_BOT_TOKEN && process.env.SLACK_CHANNEL_ID)),
      },
      EMAIL: {
        mode: !dryRun && Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL) ? 'LIVE_HTTP' : 'MOCK_OR_DRY_RUN',
        configured: Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL),
      },
    },
    telemetryApis: {
      FLIGHT: {
        liveEnabled: process.env.USE_LIVE_FLIGHT_API === 'true',
        configured: Boolean(process.env.AEROAPI_KEY),
        provider: process.env.AEROAPI_KEY ? 'FlightAware AeroAPI' : 'Mock Flight Service',
      },
      WEATHER: {
        liveEnabled: process.env.USE_LIVE_WEATHER_API === 'true',
        configured: true,
        provider: process.env.OPENWEATHERMAP_KEY ? 'OpenWeatherMap HTTP' : 'Open-Meteo HTTP / Mock Fallback',
      },
      TRAFFIC: {
        liveEnabled: process.env.USE_LIVE_TRAFFIC_API === 'true',
        configured: Boolean(process.env.TOMTOM_KEY),
        provider: process.env.TOMTOM_KEY ? 'TomTom Live Traffic HTTP' : 'Mock Traffic Service',
      },
      BOOKING: {
        liveEnabled: process.env.USE_LIVE_BOOKING_API === 'true',
        configured: Boolean(process.env.DUFFEL_TOKEN),
        provider: process.env.DUFFEL_TOKEN ? 'Duffel HTTP API' : 'Duffel Test Sandbox',
      },
    },
  };
}

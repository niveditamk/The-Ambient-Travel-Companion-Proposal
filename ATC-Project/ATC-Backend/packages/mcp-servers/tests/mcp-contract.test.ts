import { describe, expect, it } from 'vitest';
import { mcpWeatherServer } from '../src/servers/weather.server.js';

describe('MCP shared contract boundary', () => {
  it('validates shared request and response envelopes for a successful tool call', async () => {
    const response = await mcpWeatherServer.handleRequest({
      id: 'weather-1',
      name: 'getWeather',
      parameters: { airportCode: 'JFK' },
      mode: 'mock',
    });

    expect(response).toMatchObject({
      requestId: 'weather-1',
      success: true,
      data: { weather: { condition: expect.any(String) } },
    });
    expect(response.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('returns a typed validation error without invoking a malformed tool call', async () => {
    const response = await mcpWeatherServer.handleRequest({
      id: 'weather-2',
      name: 'getWeather',
      parameters: { airportCode: 'too-long' },
      mode: 'mock',
    });

    expect(response.success).toBe(false);
    expect(response.error?.code).toBe('VALIDATION_ERROR');
  });
});

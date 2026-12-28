import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock weather data
const MOCK_WEATHER_DATA = {
  'JFK': {
    condition: 'partly-cloudy',
    temperature: 52,
    windSpeed: 12,
    visibility: 10,
    precipitation: 0,
    humidity: 65,
  },
  'LAX': {
    condition: 'clear',
    temperature: 68,
    windSpeed: 8,
    visibility: 10,
    precipitation: 0,
    humidity: 45,
  },
  'SFO': {
    condition: 'fog',
    temperature: 58,
    windSpeed: 5,
    visibility: 3,
    precipitation: 0,
    humidity: 80,
  },
};

/**
 * MCP Weather Server - Weather analysis for flight risk assessment
 */
export const mcpWeatherServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'weather';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      getWeather: z.object({
        airportCode: z.string().length(3),
      }),
      getWeatherForLeg: z.object({
        departureAirport: z.string().length(3),
        arrivalAirport: z.string().length(3),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'getWeather': {
        const airportCode = rest.airportCode;
        const weather = MOCK_WEATHER_DATA[airportCode];
        if (!weather) {
          return { error: `Weather data not available for ${airportCode}` };
        }
        return { weather };
      }

      case 'getWeatherForLeg': {
        const dep = rest.departureAirport;
        const arr = rest.arrivalAirport;
        const depWeather = MOCK_WEATHER_DATA[dep];
        const arrWeather = MOCK_WEATHER_DATA[arr];
        
        return {
          departure: depWeather || { condition: 'unknown', temperature: 0 },
          arrival: arrWeather || { condition: 'unknown', temperature: 0 },
        };
      }

      default:
        return { error: 'Unknown weather operation' };
    }
  }
};

/**
 * Get weather for an airport
 */
export async function getWeather(
  airportCode: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpWeatherServer.handleRequest({
    id: `${Date.now()}-weather`,
    name: 'getWeather',
    parameters: { airportCode, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get weather');
  }

  return result.data;
}

/**
 * Get weather for flight leg (departure and arrival)
 */
export async function getWeatherForLeg(
  departureAirport: string,
  arrivalAirport: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpWeatherServer.handleRequest({
    id: `${Date.now()}-weather-leg`,
    name: 'getWeatherForLeg',
    parameters: { departureAirport, arrivalAirport, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get weather for leg');
  }

  return result.data;
}

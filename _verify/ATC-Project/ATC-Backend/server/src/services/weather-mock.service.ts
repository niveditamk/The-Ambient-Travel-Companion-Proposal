/**
 * Mock Weather Service
 * Location-aware weather data for travel disruption scenarios
 */

export interface WeatherResult {
  temperature: number;
  condition: 'CLEAR' | 'PARTLY_CLOUDY' | 'CLOUDY' | 'RAIN' | 'STORM' | 'SNOW' | 'FOG';
  visibility: number; // km
  humidity: number;    // percentage
  windSpeed: number;   // km/h
  windDirection: string;
  pressure: number;    // hPa
}

export interface ForecastEntry {
  time: string;
  temperature: number;
  condition: string;
  precipitationProbability: number;
  windSpeed: number;
}

export interface WeatherForecastResult {
  current: WeatherResult;
  forecast: ForecastEntry[];
}

function isNearNYC(lat: number, lon: number): boolean {
  return lat >= 40.2 && lat <= 41.2 && lon >= -74.5 && lon <= -73.5;
}

function isNearSFO(lat: number, lon: number): boolean {
  return lat >= 37.2 && lat <= 38.2 && lon >= -123.0 && lon <= -122.0;
}

function isNearDEN(lat: number, lon: number): boolean {
  return lat >= 39.3 && lat <= 40.0 && lon >= -105.5 && lon <= -104.0;
}

export function getWeather(lat: number, lon: number): WeatherResult {
  if (isNearNYC(lat, lon)) {
    return {
      temperature: 8,
      condition: 'RAIN',
      visibility: 3,
      humidity: 88,
      windSpeed: 28,
      windDirection: 'NE',
      pressure: 1005,
    };
  }

  if (isNearSFO(lat, lon)) {
    return {
      temperature: 18,
      condition: 'CLEAR',
      visibility: 15,
      humidity: 45,
      windSpeed: 12,
      windDirection: 'W',
      pressure: 1018,
    };
  }

  if (isNearDEN(lat, lon)) {
    return {
      temperature: 3,
      condition: 'SNOW',
      visibility: 5,
      humidity: 72,
      windSpeed: 20,
      windDirection: 'NW',
      pressure: 1010,
    };
  }

  // Default: moderate conditions
  return {
    temperature: 15,
    condition: 'PARTLY_CLOUDY',
    visibility: 10,
    humidity: 60,
    windSpeed: 15,
    windDirection: 'SW',
    pressure: 1013,
  };
}

export function getWeatherForecast(lat: number, lon: number, hours: number = 12): WeatherForecastResult {
  const current = getWeather(lat, lon);
  const forecast: ForecastEntry[] = [];
  const now = Date.now();

  for (let h = 1; h <= hours; h++) {
    const isNYC = isNearNYC(lat, lon);
    const isDEN = isNearDEN(lat, lon);

    let condition = current.condition;
    let precip = 0;

    if (isNYC) {
      // Deteriorating weather in NYC
      condition = h <= 3 ? 'RAIN' : h <= 6 ? 'STORM' : 'RAIN';
      precip = h <= 3 ? 0.6 : h <= 6 ? 0.85 : 0.5;
    } else if (isDEN) {
      condition = h <= 4 ? 'SNOW' : 'CLOUDY';
      precip = h <= 4 ? 0.7 : 0.2;
    } else {
      precip = 0.1;
    }

    forecast.push({
      time: new Date(now + h * 3600000).toISOString(),
      temperature: current.temperature + (Math.random() * 4 - 2),
      condition,
      precipitationProbability: precip,
      windSpeed: current.windSpeed + (Math.random() * 10 - 5),
    });
  }

  return { current, forecast };
}

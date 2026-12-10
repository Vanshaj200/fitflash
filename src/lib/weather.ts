import type { Season, WeatherSnapshot } from '../types';
import { getCachedWeather, saveCachedWeather } from './db';

export const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes (never poll every 1-3s)

export function wmoCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain Showers';
  if (code <= 86) return 'Snow Showers';
  return 'Thunderstorm';
}

export function deriveSeasonFromWeather(
  apparentTempC: number,
  precipitationMm: number,
  weatherCode: number
): Season {
  const isRainCode =
    (weatherCode >= 51 && weatherCode <= 67) ||
    (weatherCode >= 80 && weatherCode <= 82) ||
    weatherCode >= 95;
  if (precipitationMm > 0.2 || isRainCode) {
    return 'rainy';
  }
  if (apparentTempC <= 14) {
    return 'winter';
  }
  if (apparentTempC >= 25) {
    return 'summer';
  }
  return 'spring';
}

export async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number,
  cityLabel = 'Current Location'
): Promise<WeatherSnapshot> {
  const t0 = performance.now();
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(latitude.toFixed(4))}` +
    `&longitude=${encodeURIComponent(longitude.toFixed(4))}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m` +
    `&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const data = await res.json();
  const cur = data.current ?? {};
  const tempC = Number(cur.temperature_2m ?? 21);
  const apparentTempC = Number(cur.apparent_temperature ?? tempC);
  const precipitationMm = Number(cur.precipitation ?? 0);
  const windKmh = Number(cur.wind_speed_10m ?? 0);
  const humidityPct = Number(cur.relative_humidity_2m ?? 50);
  const weatherCode = Number(cur.weather_code ?? 0);
  const fetchLatencyMs = Math.round(performance.now() - t0);

  const snapshot: WeatherSnapshot = {
    tempC,
    apparentTempC,
    precipitationMm,
    windKmh,
    humidityPct,
    weatherCode,
    conditionLabel: wmoCodeToLabel(weatherCode),
    detectedSeason: deriveSeasonFromWeather(apparentTempC, precipitationMm, weatherCode),
    cityLabel,
    fetchedAt: Date.now(),
    fetchLatencyMs,
  };

  await saveCachedWeather(snapshot);
  return snapshot;
}

export async function geocodeCity(query: string): Promise<{
  latitude: number;
  longitude: number;
  label: string;
} | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const first = data?.results?.[0];
  if (!first) return null;
  return {
    latitude: first.latitude,
    longitude: first.longitude,
    label: [first.name, first.country_code].filter(Boolean).join(', '),
  };
}

export function getBrowserCoords(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 15 * 60 * 1000 }
    );
  });
}

export function createFallbackWeather(season: Season = 'spring'): WeatherSnapshot {
  const presets: Record<Season, { tempC: number; precip: number; code: number; label: string }> = {
    winter: { tempC: 8, precip: 0, code: 2, label: 'Crisp & Cold' },
    summer: { tempC: 31, precip: 0, code: 0, label: 'Sunny & Warm' },
    rainy: { tempC: 19, precip: 3.4, code: 63, label: 'Rain' },
    spring: { tempC: 21, precip: 0, code: 1, label: 'Mild Breeze' },
  };
  const p = presets[season];
  return {
    tempC: p.tempC,
    apparentTempC: p.tempC,
    precipitationMm: p.precip,
    windKmh: 10,
    humidityPct: season === 'rainy' ? 84 : 52,
    weatherCode: p.code,
    conditionLabel: p.label,
    detectedSeason: season,
    cityLabel: 'Preset Weather',
    fetchedAt: Date.now(),
    fetchLatencyMs: 0,
  };
}

/**
 * Stale-while-revalidate weather loader:
 * Returns cached weather in 0 ms when available, refreshing quietly in background if >20 mins old.
 */
export async function getWeatherFast(
  cityQuery: string,
  onBackgroundUpdate?: (fresh: WeatherSnapshot) => void
): Promise<WeatherSnapshot> {
  const cached = await getCachedWeather();
  const isFresh = cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS;

  if (cached && isFresh) {
    return cached;
  }

  const refresh = async (): Promise<WeatherSnapshot> => {
    try {
      if (cityQuery.trim()) {
        const geo = await geocodeCity(cityQuery);
        if (geo) {
          const fresh = await fetchOpenMeteoWeather(geo.latitude, geo.longitude, geo.label);
          onBackgroundUpdate?.(fresh);
          return fresh;
        }
      }
      const coords = await getBrowserCoords();
      const fresh = await fetchOpenMeteoWeather(coords.latitude, coords.longitude, 'Local Weather');
      onBackgroundUpdate?.(fresh);
      return fresh;
    } catch {
      const fallback = cached ?? createFallbackWeather('spring');
      return fallback;
    }
  };

  if (cached) {
    void refresh();
    return cached;
  }

  return refresh();
}

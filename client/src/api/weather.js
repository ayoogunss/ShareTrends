const CACHE_MS = 15 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const RATE_LIMIT_MS = 15 * 60 * 1000;
const memory = new Map();
const pending = new Map();
const labels = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Moderate drizzle',
  55: 'Dense drizzle', 61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
  71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
  85: 'Slight snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with hail', 99: 'Thunderstorm with heavy hail',
};

function read(key) {
  const fallback = memory.get(key);
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && Number.isFinite(value.nextAttempt)) {
      // A failed storage write must not hide a newer in-memory cooldown.
      return fallback?.nextAttempt > value.nextAttempt ? fallback : value;
    }
  } catch { /* Storage can be unavailable or contain invalid JSON. */ }
  return fallback ?? {};
}

function save(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Use memory instead. */ }
}

// Share requests across React remounts and use the visitor's connection instead of Render.
export async function getWeather(lat, lon) {
  const key = `weather:v1:${lat},${lon}`;
  const cached = read(key);
  if (cached.nextAttempt > Date.now()) return cached;
  if (pending.has(key)) return pending.get(key);

  const refresh = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let retryMs = RETRY_MS;
    try {
      const params = new URLSearchParams({
        latitude: String(lat), longitude: String(lon),
        current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
        temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', timezone: 'auto',
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        const retryAfter = response.headers.get('Retry-After');
        const delay = retryAfter === null ? 0 : /^\d+$/.test(retryAfter)
          ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
        retryMs = Math.max(response.status === 429 ? RATE_LIMIT_MS : RETRY_MS, delay || 0);
        throw new Error(`Weather request failed (${response.status})`);
      }
      const { current } = await response.json();
      if (!current || !['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'weather_code']
        .every(field => Number.isFinite(current[field]))) {
        throw new Error('Invalid weather response');
      }
      const result = {
        weather: {
          temperature: current.temperature_2m, humidity: current.relative_humidity_2m,
          windSpeed: current.wind_speed_10m,
          condition: labels[current.weather_code] ?? 'Current conditions',
        },
        updatedAt: Date.now(), nextAttempt: Date.now() + CACHE_MS, stale: false,
      };
      save(key, result);
      return result;
    } catch {
      const result = { ...cached, stale: true, nextAttempt: Date.now() + retryMs };
      save(key, result);
      return result;
    } finally {
      clearTimeout(timeout);
    }
  })();
  pending.set(key, refresh);
  try { return await refresh; } finally { pending.delete(key); }
}

import { useEffect, useState } from 'react';
import { getWeather } from '../api/weather.js';

export function WeatherDisplay({ lat = 30.6371, lon = -96.3253 }) {
  const [result, setResult] = useState(null);
  const location = `${lat},${lon}`;

  useEffect(() => {
    let active = true;
    let timer;
    async function refresh() {
      const data = await getWeather(lat, lon);
      if (!active) return;
      setResult({ ...data, location });
      timer = setTimeout(refresh, Math.min(2147483647, Math.max(1000, data.nextAttempt - Date.now())));
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [lat, lon, location]);

  if (!result || result.location !== location) {
    return <div className="weather-pill weather-status">Loading weather...</div>;
  }

  const { weather, stale, updatedAt } = result;
  if (!weather) {
    return <div className="weather-pill weather-status">Weather unavailable. Retrying automatically.</div>;
  }

  return (
    <div className="weather-pill" aria-label="Current weather">
      <strong className="weather-temp">{Math.round(weather.temperature)}°F</strong>
      <span className="weather-sep">{' • '}</span>
      <span className="weather-condition">{weather.condition}</span>
      <span className="weather-sep">{' | '}</span>
      <span className="weather-meta">
        Humidity {weather.humidity}%{' • '}Wind {Math.round(weather.windSpeed)} mph
      </span>
      {stale && <span> — Cached weather, updated {new Date(updatedAt).toLocaleString()}</span>}
      {' · '}<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo</a>
    </div>
  );
}

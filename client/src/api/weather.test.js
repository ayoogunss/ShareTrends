// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
let getWeather;
const success = () => new Response(JSON.stringify({ current: {
  temperature_2m: 72, relative_humidity_2m: 50, wind_speed_10m: 8, weather_code: 0,
} }));
beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.resetModules();
  ({ getWeather } = await import('./weather.js'));
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => success()));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('uses Open-Meteo directly, deduplicates requests and persists cached weather across reloads', async () => {
  const [first, second] = await Promise.all([getWeather(30, -96), getWeather(30, -96)]);
  expect(first).toEqual(second);
  expect(first.weather.temperature).toBe(72);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(new URL(fetch.mock.calls[0][0]).origin).toBe('https://api.open-meteo.com');
  vi.resetModules();
  const reloaded = await import('./weather.js');
  expect(await reloaded.getWeather(30, -96)).toEqual(first);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('persists a 429 cooldown, honors Retry-After and recovers after it expires', async () => {
  fetch.mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '1800' } }));
  const failure = await getWeather(30, -96);
  expect(failure.nextAttempt - Date.now()).toBe(1800000);
  expect(failure.weather).toBeUndefined();
  vi.resetModules();
  const reloaded = await import('./weather.js');
  await reloaded.getWeather(30, -96);
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1800000);
  expect((await reloaded.getWeather(30, -96)).weather.temperature).toBe(72);
});

it('keeps stale weather during a network failure and refreshes after the cooldown', async () => {
  const initial = await getWeather(30, -96);
  vi.advanceTimersByTime(900000);
  fetch.mockRejectedValueOnce(new TypeError('Network unavailable'));
  const stale = await getWeather(30, -96);
  expect(stale.weather).toEqual(initial.weather);
  expect(stale.stale).toBe(true);
  expect(stale.updatedAt).toBe(initial.updatedAt);
  await getWeather(30, -96);
  expect(fetch).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60000);
  expect((await getWeather(30, -96)).stale).toBe(false);
});

it('rejects malformed weather and times out stalled requests', async () => {
  fetch.mockResolvedValueOnce(new Response('{}'));
  expect((await getWeather(30, -96)).weather).toBeUndefined();
  fetch.mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('Aborted')));
  }));
  const request = getWeather(31, -96);
  await vi.advanceTimersByTimeAsync(10000);
  expect((await request).stale).toBe(true);
});

it('continues using the cache when browser storage is blocked', async () => {
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  try {
    await getWeather(30, -96);
    await getWeather(30, -96);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    write.mockRestore();
  }
});

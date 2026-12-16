// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { WeatherDisplay } from './WeatherDisplay.jsx';
import { getWeather } from '../api/weather.js';
vi.mock('../api/weather.js', () => ({ getWeather: vi.fn() }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetAllMocks(); });

it('automatically retries after failure and stops polling on unmount', async () => {
  vi.useFakeTimers();
  getWeather.mockResolvedValueOnce({ nextAttempt: Date.now() + 60000, stale: true });
  getWeather.mockImplementation(async () => ({
    weather: { temperature: 72, humidity: 50, windSpeed: 8, condition: 'Clear sky' },
    nextAttempt: Date.now() + 900000, updatedAt: Date.now(), stale: false,
  }));
  const view = render(<WeatherDisplay />);
  await act(async () => {});
  expect(screen.getByText(/Retrying automatically/)).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(screen.getByText('Clear sky')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Weather data by Open-Meteo' })).toBeTruthy();
  view.unmount();
  await vi.advanceTimersByTimeAsync(900000);
  expect(getWeather).toHaveBeenCalledTimes(2);
});

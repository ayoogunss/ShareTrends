// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import LoginPage from './LoginPage.jsx';
import StaffPage from './StaffPage.jsx';
import { getSession } from '../api/cashierApi.js';
vi.mock('../api/cashierApi.js', () => ({ getSession: vi.fn(), login: vi.fn(), logout: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
});

it('offers Google sign-in when the server is configured', async () => {
    getSession.mockResolvedValue({ user: null, csrfToken: 'token', googleEnabled: true });
    render(<LoginPage />);
    expect((await screen.findByRole('link', { name: 'Sign in with Google' })).getAttribute('href')).toBe('/auth/google');
});

it('preserves the selected manager destination through Google sign-in', async () => {
    window.history.replaceState({}, '', '/login?role=manager');
    getSession.mockResolvedValue({ user: null, csrfToken: 'token', googleEnabled: true });
    render(<LoginPage />);
    expect((await screen.findByRole('link', { name: 'Sign in with Google' })).getAttribute('href')).toBe('/auth/google?role=manager');
});

it('preserves the selected cashier destination through Google sign-in', async () => {
    window.history.replaceState({}, '', '/login?role=cashier');
    getSession.mockResolvedValue({ user: null, csrfToken: 'token', googleEnabled: true });
    render(<LoginPage />);
    expect((await screen.findByRole('link', { name: 'Sign in with Google' })).getAttribute('href')).toBe('/auth/google?role=cashier');
});

it('shows both views for the approved dual-permission account', async () => {
    getSession.mockResolvedValue({ user: { username: 'google_reveille', role: 'cashier', permissions: ['cashier', 'manager'] }, csrfToken: 'token' });
    render(<StaffPage />);
    expect((await screen.findByRole('link', { name: 'Open Cashier' })).getAttribute('href')).toBe('/cashier');
    expect(screen.getByRole('link', { name: 'Open Manager' }).getAttribute('href')).toBe('/manager');
});

it('does not offer the manager view to a cashier-only account', async () => {
    getSession.mockResolvedValue({ user: { username: 'cashier1', permissions: ['cashier'] }, csrfToken: 'token' });
    render(<StaffPage />);
    await screen.findByRole('link', { name: 'Open Cashier' });
    expect(screen.queryByRole('link', { name: 'Open Manager' })).toBeNull();
});

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManagerPage from './ManagerPage.jsx';
import LoginPage from './LoginPage.jsx';
import { getSession, login, logout } from '../api/cashierApi.js';

vi.mock('../api/cashierApi.js', () => ({ getSession: vi.fn(), login: vi.fn(), logout: vi.fn() }));
beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => JSON.stringify({ inventory: [], employees: [], menuItems: [] }) })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('denies cashier access before fetching manager data', async () => {
    getSession.mockResolvedValue({ user: { role: 'cashier' }, csrfToken: 'token' });
    render(<ManagerPage />);
    await screen.findByText('Manager access required.');
    expect(fetch).not.toHaveBeenCalled();
});

it('shows the manager identity and attaches the session token to requests', async () => {
    getSession.mockResolvedValue({ user: { role: 'manager', username: 'manager1' }, csrfToken: 'manager-token' });
    render(<ManagerPage />);
    await screen.findByText('Signed in as manager1');
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/manager'), expect.objectContaining({
        headers: expect.objectContaining({ 'X-CSRF-Token': 'manager-token' })
    })));
    logout.mockRejectedValue(new Error('Sign out failed'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('Sign out failed');
    expect(logout).toHaveBeenCalledWith('manager-token');
});

it('retires a menu item and keeps it visible as retired', async () => {
    getSession.mockResolvedValue({ user: { role: 'manager', username: 'manager1' }, csrfToken: 'manager-token' });
    const dashboard = {
        inventory: [],
        employees: [],
        menuItems: [{ id: 7, name: 'Milk Tea', price: 4.5, category: 'Tea', isActive: true }]
    };
    fetch.mockImplementation(async (url, options = {}) => {
        const body = url === '/manager/menu/retire'
            ? { success: true, menuItems: [{ ...dashboard.menuItems[0], isActive: false }] }
            : url === '/manager/menu/restore'
                ? { success: true, menuItems: dashboard.menuItems }
                : dashboard;
        return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify(body),
            json: async () => body,
            options
        };
    });

    render(<ManagerPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Menu' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retire' }));

    await screen.findByText('Milk Tea [Tea] (Retired)');
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(screen.queryByText('Milk Tea [Tea] (Retired)')).toBeNull());
    expect(screen.getByRole('button', { name: 'Retire' })).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith('/manager/menu/retire', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ id: 7 }),
        headers: expect.objectContaining({ 'X-CSRF-Token': 'manager-token' })
    }));
    expect(fetch).toHaveBeenCalledWith('/manager/menu/restore', expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ id: 7 }),
        headers: expect.objectContaining({ 'X-CSRF-Token': 'manager-token' })
    }));
});

it('submits manager credentials through the shared React login form', async () => {
    getSession.mockResolvedValue({ user: null, csrfToken: 'login-token' });
    login.mockRejectedValue(new Error('Invalid username or password.'));
    render(<LoginPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'manager1' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a test password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('Invalid username or password.');
    expect(login).toHaveBeenCalledWith('manager1', 'a test password', 'login-token');
});

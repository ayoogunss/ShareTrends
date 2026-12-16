// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import RecentOrders from './RecentOrders.jsx';
import { request } from '../api/cashierApi.js';
vi.mock('../api/cashierApi.js', () => ({ request: vi.fn() }));
let order;
beforeEach(() => {
    vi.resetAllMocks();
    const now = Date.now();
    order = { orderId: 42, total: '10.65', placedAt: new Date(now).toISOString(),
        serverNow: new Date(now).toISOString(), cancelUntil: new Date(now + 300000).toISOString(), cancelledAt: null };
    request.mockImplementation(async url => {
        if (url.endsWith('/cancel')) { order = { ...order, cancelledAt: new Date().toISOString() }; return { status: 'cancelled' }; }
        return { orders: [order] };
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('loads persisted orders and confirms cancellation using the CSRF token', async () => {
    render(<RecentOrders token="csrf" refreshKey={0} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel order #42' }));
    await screen.findByText('Cancelled');
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith('/cashier/orders/42/cancel', {
        method: 'POST', headers: { 'X-CSRF-Token': 'csrf' }
    });
    expect(screen.queryByRole('button', { name: 'Cancel order #42' })).toBeNull();
});

it('does not cancel when confirmation is declined', async () => {
    window.confirm.mockReturnValue(false);
    render(<RecentOrders token="csrf" refreshKey={0} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel order #42' }));
    expect(request).toHaveBeenCalledTimes(1);
});

it('manual refresh shows progress and updates a cancelled order from the server', async () => {
    render(<RecentOrders token="csrf" refreshKey={0} />);
    await screen.findByRole('button', { name: 'Cancel order #42' });
    let finish;
    request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh orders' }));
    expect(screen.getByRole('button', { name: 'Refreshing orders…' }).disabled).toBe(true);
    finish({ orders: [{ ...order, cancelledAt: new Date().toISOString() }] });
    await screen.findByText('Cancelled');
    expect(screen.getByText(/Orders refreshed at/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel order #42' })).toBeNull();
});

it('a failed refresh keeps the previous orders and allows retry', async () => {
    render(<RecentOrders token="csrf" refreshKey={0} />);
    await screen.findByRole('button', { name: 'Cancel order #42' });
    request.mockRejectedValueOnce(new Error('Unable to fetch orders.'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh orders' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Cancel order #42' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh orders' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});

it('disables expired orders using the server clock', async () => {
    order.serverNow = new Date(Date.parse(order.cancelUntil) + 1000).toISOString();
    render(<RecentOrders token="csrf" refreshKey={0} />);
    const button = await screen.findByRole('button', { name: 'Cancel order #42' });
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Cancellation window closed')).toBeTruthy();
});

it('prevents duplicate clicks and reconciles after a failed request', async () => {
    let reject;
    request.mockImplementation(async url => {
        if (url.endsWith('/cancel')) return new Promise((resolve, fail) => { reject = fail; });
        return { orders: [order] };
    });
    render(<RecentOrders token="csrf" refreshKey={0} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel order #42' }));
    expect(screen.getByRole('button', { name: 'Cancelling…' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelling…' }));
    expect(request.mock.calls.filter(([url]) => url.endsWith('/cancel'))).toHaveLength(1);
    reject(new Error('Connection lost. Refresh before retrying.'));
    await screen.findByText('Connection lost. Refresh before retrying.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel order #42' }).disabled).toBe(false));
});

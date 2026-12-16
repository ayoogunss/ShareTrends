// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import CashierPage from './CashierPage.jsx';
vi.mock('./RecentOrders.jsx', () => ({ default: () => null }));

const menu = [{ menu_item_id: 2, item_name: '<Milk Tea>', base_price: '4.35', category: 'Milk Series' }];
const session = { user: { cashier_id: 1, cashier_name: 'Example Cashier', role: 'cashier' }, csrfToken: 'test-csrf-token' };
const response = (body, ok = true) => ({ ok, json: async () => body });
let post;

beforeEach(() => {
    post = vi.fn(async () => response({ orderId: 42, total: '10.65' }));
    vi.stubGlobal('fetch', vi.fn(async (url, options) => {
        if (url === '/cashier/menu') return response(menu);
        if (url === '/auth/me') return response(session);
        if (url === '/cashier/orders') return post(options);
        throw new Error(`Unexpected URL: ${url}`);
    }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function startOrder() {
    render(<StrictMode><CashierPage /></StrictMode>);
    const add = await screen.findByRole('button', { name: 'Add <Milk Tea>' });
    fireEvent.click(add);
    fireEvent.click(add);
    expect(screen.getByText('Signed in as Example Cashier')).toBeTruthy();
    expect(screen.queryByLabelText('Cashier')).toBeNull();
    fireEvent.change(screen.getByLabelText('Tip ($)'), { target: { value: '1.25' } });
}
const amount = label => screen.getByText(label, { selector: 'dt' }).nextElementSibling.textContent;

describe('cashier React interface', () => {
    it('loads categories, safely displays names, changes quantities and validates tips', async () => {
        await startOrder();
        expect(screen.getByRole('heading', { name: 'Milk Series' })).toBeTruthy();
        expect(screen.getByText('2x <Milk Tea>')).toBeTruthy();
        expect(amount('Subtotal')).toBe('$8.70');
        expect(amount('Tax (8%)')).toBe('$0.70');
        expect(amount('Total')).toBe('$10.65');
        expect(screen.getByRole('link').getAttribute('href')).toBe('/');
        const tip = screen.getByLabelText('Tip ($)');
        for (const value of ['-1', '1.001', 'not money', '1000000']) {
            fireEvent.change(tip, { target: { value } });
            expect(tip.getAttribute('aria-invalid')).toBe('true');
            expect(screen.getByRole('button', { name: 'Charge' }).disabled).toBe(true);
        }
        fireEvent.change(tip, { target: { value: '' } });
        expect(amount('Total')).toBe('$9.40');
        fireEvent.click(screen.getByRole('button', { name: 'Remove one <Milk Tea>' }));
        expect(amount('Subtotal')).toBe('$4.35');
        fireEvent.click(screen.getByRole('button', { name: 'Remove one <Milk Tea>' }));
        expect(amount('Total')).toBe('$0.00');
        expect(screen.getByRole('button', { name: 'Charge' }).disabled).toBe(true);
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add <Milk Tea>' }));
    });

    it('blocks repeat submissions and clears only successfully saved orders', async () => {
        let resolveRequest;
        post.mockImplementation(() => new Promise(resolve => { resolveRequest = resolve; }));
        await startOrder();
        const form = screen.getByRole('form', { name: 'Current order' });
        fireEvent.submit(form);
        fireEvent.submit(form);
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][0].headers['X-CSRF-Token']).toBe(session.csrfToken);
        expect(screen.getByRole('button', { name: 'Sign out' }).disabled).toBe(true);
        expect(screen.getByRole('button', { name: 'Add <Milk Tea>' }).disabled).toBe(true);
        expect(JSON.parse(post.mock.calls[0][0].body)).toEqual({ tip: '1.25', items: [{ itemId: 2, quantity: 2 }] });
        await act(async () => resolveRequest(response({ error: 'Insufficient inventory.' }, false)));
        expect(screen.getByText(/Your cart has been kept/)).toBeTruthy();
        expect(amount('Total')).toBe('$10.65');
        fireEvent.submit(form);
        await act(async () => resolveRequest(response({ orderId: 42, total: '10.65' })));
        expect(screen.getByText('Order #42 saved. Total: $10.65.')).toBeTruthy();
        expect(within(screen.getByRole('list', { name: 'Order items' })).getByText('No items in the current order.')).toBeTruthy();
        expect(screen.getByLabelText('Tip ($)').value).toBe('0.00');
        expect(screen.getByText('Signed in as Example Cashier')).toBeTruthy();
    });

    it('preserves the cart after connection failures and malformed success responses', async () => {
        await startOrder();
        post.mockRejectedValueOnce(new Error('Connection lost'));
        fireEvent.click(screen.getByRole('button', { name: 'Charge' }));
        await screen.findByText(/Connection lost.*cart has been kept/);
        expect(amount('Total')).toBe('$10.65');
        post.mockResolvedValueOnce(response({}));
        fireEvent.click(screen.getByRole('button', { name: 'Charge' }));
        await screen.findByText(/Unable to confirm the saved order/);
        expect(screen.getByText('2x <Milk Tea>')).toBeTruthy();
    });

    it('shows loading errors and supports retrying', async () => {
        fetch.mockResolvedValueOnce(response({ error: 'Menu unavailable' }, false));
        render(<CashierPage />);
        expect(screen.getByText('Loading menu and cashiers…')).toBeTruthy();
        await screen.findByRole('alert');
        fireEvent.click(screen.getByRole('button', { name: 'Retry loading' }));
        await screen.findByRole('button', { name: 'Add <Milk Tea>' });
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('keeps checkout disabled when the menu is empty', async () => {
        fetch.mockImplementation(async url => response(url === '/auth/me' ? session : []));
        render(<CashierPage />);
        await screen.findByText('No menu items available.');
        expect(screen.getByText('Signed in as Example Cashier')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Charge' }).disabled).toBe(true);
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    });

    it('does not enable checkout without a signed-in user', async () => {
        fetch.mockImplementation(async url => response(url === '/auth/me' ? { user: null } : menu));
        render(<CashierPage />);
        await screen.findByRole('alert');
        expect(screen.getByRole('button', { name: 'Charge' }).disabled).toBe(true);
    });

    it('sends the CSRF token on sign out and reports a failed logout', async () => {
        await startOrder();
        fetch.mockResolvedValueOnce(response({ error: 'Unable to sign out.' }, false));
        fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
        await screen.findByText('Unable to sign out.');
        expect(fetch).toHaveBeenLastCalledWith('/auth/logout', expect.objectContaining({
            method: 'POST', headers: { 'X-CSRF-Token': session.csrfToken }
        }));
    });
});

import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../api/cashierApi.js';

export default function RecentOrders({ token, refreshKey }) {
    const [orders, setOrders] = useState([]);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [lastRefreshed, setLastRefreshed] = useState(null);
    const [now, setNow] = useState(Date.now());
    const [offset, setOffset] = useState(0);
    const pending = useRef(false);
    const sequence = useRef(0);
    const refresh = useCallback(async () => {
        const version = ++sequence.current;
        setRefreshing(true);
        try {
            const data = await request('/cashier/orders');
            if (version !== sequence.current) return;
            if (!Array.isArray(data.orders)) throw new Error('Unable to load recent orders.');
            setOrders(data.orders);
            setNow(Date.now());
            setLastRefreshed(new Date());
            if (data.orders.length) setOffset(Date.parse(data.orders[0].serverNow) - Date.now());
            setError('');
        } catch (err) { if (version === sequence.current) setError(err.message); }
        finally { if (version === sequence.current) setRefreshing(false); }
    }, []);
    useEffect(() => {
        refresh();
        const poll = setInterval(refresh, 30000);
        const clock = setInterval(() => setNow(Date.now()), 1000);
        return () => { sequence.current++; clearInterval(poll); clearInterval(clock); };
    }, [refresh, refreshKey]);

    async function cancel(order) {
        if (pending.current || !window.confirm(`Cancel order #${order.orderId}? This restores its inventory and removes it from sales totals.`)) return;
        pending.current = true; setBusy(order.orderId); setMessage('');
        try {
            await request(`/cashier/orders/${order.orderId}/cancel`, {
                method: 'POST', headers: { 'X-CSRF-Token': token }
            });
            setOrders(current => current.map(item => item.orderId === order.orderId ? { ...item, cancelledAt: new Date().toISOString() } : item));
            setMessage(`Order #${order.orderId} cancelled.`);
        } catch (err) { setMessage(err.message); }
        finally { await refresh(); pending.current = false; setBusy(null); }
    }

    return <section className="order-panel" aria-label="Recent orders" aria-busy={refreshing}>
        <h2>Recent orders</h2>
        <p>Your latest 100 orders from the past 24 hours. Cancellation is available for five minutes after placement.</p>
        <button type="button" disabled={refreshing || busy !== null} onClick={refresh}>{refreshing ? 'Refreshing orders…' : 'Refresh orders'}</button>
        <p role="status">{refreshing ? 'Fetching the latest order statuses…' : lastRefreshed ? `Orders refreshed at ${lastRefreshed.toLocaleTimeString()}.` : ''}</p>
        {error && <p role="alert">{error}</p>}
        <p role="status">{message}</p>
        {!orders.length && !refreshing && !error && <p>No recent orders.</p>}
        <ul>{orders.map(order => {
            const seconds = Math.max(0, Math.ceil((Date.parse(order.cancelUntil) - now - offset) / 1000));
            return <li key={order.orderId}>
                <span>Order #{order.orderId} — ${Number(order.total).toFixed(2)} — {new Date(order.placedAt).toLocaleString()} </span>
                {order.cancelledAt ? <strong>Cancelled</strong> : <>
                    <span>{seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} remaining` : 'Cancellation window closed'}</span>{' '}
                    <button type="button" disabled={!token || busy !== null || !(seconds > 0)} onClick={() => cancel(order)}>
                        {busy === order.orderId ? 'Cancelling…' : `Cancel order #${order.orderId}`}
                    </button>
                </>}
            </li>;
        })}</ul>
    </section>;
}

import { useEffect, useState } from 'react';
import { getSession, logout } from '../api/cashierApi.js';
import { hasPermission } from '../utils/staffPermissions.js';

export default function StaffPage() {
    const [session, setSession] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        getSession(controller.signal).then(data => {
            if (controller.signal.aborted) return;
            if (!data.user) return window.location.replace('/login');
            setSession(data);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, []);
    return <main className="cashier-page">
        <h1>Choose your staff view</h1>
        {error && <p role="alert">{error}</p>}
        {!session && !error && <p role="status">Loading your access…</p>}
        {session && <>
            <p>Signed in as {session.user.username}</p>
            <nav aria-label="Staff views">
                {hasPermission(session.user, 'cashier') && <p><a href="/cashier">Open Cashier</a></p>}
                {hasPermission(session.user, 'manager') && <p><a href="/manager">Open Manager</a></p>}
            </nav>
            <button onClick={async () => { try { await logout(session.csrfToken); window.location.replace('/login'); } catch (err) { setError(err.message); } }}>Sign out</button>
        </>}
        <p><a href="/">Return to Portal Hub</a></p>
    </main>;
}

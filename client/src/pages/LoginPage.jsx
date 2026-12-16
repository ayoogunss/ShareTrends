import { useEffect, useState } from 'react';
import { getSession, login } from '../api/cashierApi';
import '../styles/cashier.css';
import { staffDestination } from '../utils/staffPermissions.js';

export default function LoginPage() {
    const requestedRole = new URLSearchParams(window.location.search).get('role');
    const googleSignInUrl = ['cashier', 'manager'].includes(requestedRole) ? `/auth/google?role=${requestedRole}` : '/auth/google';
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [token, setToken] = useState('');
    const [error, setError] = useState(() => ({
        google_failed: 'Google sign-in could not be completed. Please try again.',
        google_denied: 'This Google account is not approved for staff access.',
        google_unavailable: 'Google sign-in is not configured. Contact the project team.'
    })[new URLSearchParams(window.location.search).get('error')] || '');
    const [googleEnabled, setGoogleEnabled] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        getSession(controller.signal).then(data => {
            if (controller.signal.aborted) return;
            setGoogleEnabled(Boolean(data.googleEnabled));
            if (data.user) window.location.replace(staffDestination(data.user));
            else setToken(data.csrfToken);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, []);
    async function submit(event) {
        event.preventDefault();
        if (busy || !token) return;
        setBusy(true); setError('');
        try {
            const result = await login(username, password, token);
            window.location.replace(['/staff', '/manager', '/cashier'].includes(result.redirectTo) ? result.redirectTo : '/cashier');
        } catch (err) { setError(err.message); setPassword(''); }
        finally { setBusy(false); }
    }
    return <main className="cashier-page">
        <h1>Staff sign in</h1>
        {googleEnabled && <p><a className="google-sign-in" href={googleSignInUrl}>Sign in with Google</a></p>}
        <form className="order-panel" onSubmit={submit}>
            <label htmlFor="username">Username</label>
            <input id="username" autoComplete="username" required maxLength={100} value={username} onChange={e => setUsername(e.target.value)} />
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" required maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} />
            <p role="alert">{error}</p>
            <button disabled={!token || busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            {!token && !error && <p role="status">Preparing sign in…</p>}
        </form>
        <a href="/">Return to Portal Hub</a>
    </main>;
}

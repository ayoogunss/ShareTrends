const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const session = require('express-session');
const { once } = require('node:events');
const createGoogleRoutes = require('../routes/googleAuthRoutes');
const { resolveAccount } = require('../services/googleAuth');
const { permissions, destination } = require('../services/staffPermissions');
const { requireCashier, requireManager } = require('../middleware/auth');

test('Google flow validates state, nonce and identity before rotating the session', async t => {
    let authorization, tokenOptions, verifyOptions, exchangeCount = 0, mode = 'success';
    const account = { id: 9, role: 'cashier', cashier_id: 2, additional_permissions: ['manager'], active: true };
    const provider = {
        createClient() { return {
            generateAuthUrl(options) { authorization = options; return 'https://accounts.google.com/example'; },
            async getToken(options) { exchangeCount++; tokenOptions = options; return { tokens: { id_token: 'signed-token' } }; },
            async verifyIdToken(options) {
                verifyOptions = options;
                if (mode === 'bad-token') throw new Error('Bad signature');
                return { getPayload: () => ({ sub: 'google-user', nonce: mode === 'bad-nonce' ? 'wrong' : authorization.nonce }) };
            }
        }; },
        async resolveAccount() { return mode === 'denied' ? null : account; }
    };
    const oldId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    t.after(() => { if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = oldId; });
    const app = express();
    app.use(session({ secret: 'test-session-secret', resave: false, saveUninitialized: false }));
    app.use('/auth', createGoogleRoutes(provider));
    app.get('/me', (req, res) => res.json({ userId: req.session.userId, csrfToken: req.session.csrfToken }));
    app.get('/expire-test-login', (req, res) => { req.session.googleLogin.expires = 0; res.sendStatus(204); });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;
    let cookie = '';
    async function request(path) {
        const result = await fetch(base + path, { redirect: 'manual', headers: { Cookie: cookie } });
        if (result.headers.get('set-cookie')) cookie = result.headers.get('set-cookie').split(';')[0];
        return result;
    }
    await request('/auth/google');
    assert.deepEqual(authorization.scope, ['openid', 'email', 'profile']);
    assert.equal(authorization.code_challenge_method, 'S256');
    const invalid = await request('/auth/google/callback?code=code&state=' + '0'.repeat(64));
    assert.equal(invalid.headers.get('location'), '/login?error=google_failed');
    assert.equal(exchangeCount, 0);
    await request('/auth/google');
    await request('/expire-test-login');
    assert.equal((await request('/auth/google/callback?code=code&state=' + authorization.state)).headers.get('location'), '/login?error=google_failed');
    assert.equal(exchangeCount, 0, 'Expired login attempts do not exchange a code');
    await request('/auth/google');
    const state = authorization.state;
    const oldCookie = cookie;
    const success = await request('/auth/google/callback?code=code&state=' + state);
    assert.equal(success.headers.get('location'), '/staff');
    assert.notEqual(cookie, oldCookie);
    assert.equal(verifyOptions.audience, 'test-client-id');
    assert.equal(verifyOptions.idToken, 'signed-token');
    assert.equal(require('node:crypto').createHash('sha256').update(tokenOptions.codeVerifier).digest('base64url'), authorization.code_challenge);
    const current = await (await request('/me')).json();
    assert.equal(current.userId, 9);
    assert.equal(current.csrfToken.length, 64);
    assert.equal((await request('/auth/google/callback?code=code&state=' + state)).headers.get('location'), '/login?error=google_failed');
    assert.equal(exchangeCount, 1, 'Consumed callback cannot be replayed');
    await request('/auth/google?role=manager');
    assert.equal((await request('/auth/google/callback?code=code&state=' + authorization.state)).headers.get('location'), '/manager');
    await request('/auth/google?role=cashier');
    assert.equal((await request('/auth/google/callback?code=code&state=' + authorization.state)).headers.get('location'), '/cashier');
    for (const failure of ['bad-nonce', 'bad-token', 'denied']) {
        cookie = ''; mode = failure;
        await request('/auth/google');
        const response = await request('/auth/google/callback?code=code&state=' + authorization.state);
        assert.match(response.headers.get('location'), /google_(failed|denied)/);
        assert.equal((await (await request('/me')).json()).userId, undefined);
    }
    cookie = '';
    await request('/auth/google');
    assert.match((await request('/auth/google/callback?error=access_denied&state=' + authorization.state)).headers.get('location'), /google_failed/);
});

test('only approved, active Google identities link and permissions remain server-owned', async () => {
    const account = { id: 9, role: 'cashier', cashier_id: 2, additional_permissions: ['manager'], active: true, google_sub: null };
    const queries = [];
    const db = { async connect() { return {
        async query(sql, args) {
            queries.push({ sql, args });
            if (sql.includes('FOR UPDATE')) return { rows: args[0] === account.google_sub || (!account.google_sub && args[1] === 'reviewer@example.com') ? [{ ...account }] : [] };
            if (sql.startsWith('UPDATE google_staff_identities')) account.google_sub = args[0];
            return { rows: [] };
        }, release() {}
    }; } };
    const payload = { sub: 'verified-google-id', email: 'reviewer@example.com', hd: 'example.com', email_verified: true };
    assert.equal(await resolveAccount({ ...payload, email_verified: false }, db), null);
    assert.equal(queries.length, 0);
    assert.equal(await resolveAccount({ ...payload, email: 'stranger@example.com' }, db), null);
    assert.equal((await resolveAccount(payload, db)).id, 9);
    assert.equal(account.google_sub, payload.sub);
    assert.equal(await resolveAccount({ ...payload, sub: 'different-id' }, db), null, 'Email alone cannot replace an already linked subject');
    account.active = false;
    assert.equal(await resolveAccount(payload, db), null);
    assert.equal(queries.filter(q => q.sql.startsWith('UPDATE google_staff_identities')).length, 1);
});

test('both-role account passes both guards while single-role accounts stay restricted', () => {
    for (const [user, expected] of [
        [{ role: 'cashier', cashier_id: 1 }, ['cashier']],
        [{ role: 'manager' }, ['manager']],
        [{ role: 'cashier', cashier_id: 1, additional_permissions: ['manager'] }, ['cashier', 'manager']]
    ]) {
        assert.deepEqual(permissions(user), expected);
        for (const [role, guard] of [['cashier', requireCashier], ['manager', requireManager]]) {
            let passed = false, status;
            guard({ user }, { status(value) { status = value; return this; }, json() {} }, () => { passed = true; });
            assert.equal(passed, expected.includes(role));
            if (!passed) assert.equal(status, 403);
        }
    }
    assert.equal(destination({ role: 'cashier', cashier_id: 1, additional_permissions: ['manager'] }), '/staff');
    assert.equal(destination({ role: 'cashier', cashier_id: 1, additional_permissions: ['manager'] }, 'manager'), '/manager');
    assert.equal(destination({ role: 'cashier', cashier_id: 1, additional_permissions: ['manager'] }, 'cashier'), '/cashier');
    assert.equal(destination({ role: 'cashier', cashier_id: 1 }, 'manager'), '/cashier');
});

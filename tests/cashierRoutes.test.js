const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const session = require('express-session');
const argon2 = require('argon2');
const pool = require('../database/db');

test('cashier authentication protects pages, data, and checkout', async t => {
    const previousStaffSecret = process.env.SESSION_SECRET;
    const previousCustomerSecret =
        process.env.CUSTOMER_SESSION_SECRET;

    process.env.SESSION_SECRET =
        'test-only-secret-with-at-least-32-characters';
    process.env.CUSTOMER_SESSION_SECRET =
        'customer-test-secret-at-least-32-characters';

    t.after(() => {
        if (previousStaffSecret === undefined) {
            delete process.env.SESSION_SECRET;
        } else {
            process.env.SESSION_SECRET = previousStaffSecret;
        }

        if (previousCustomerSecret === undefined) {
            delete process.env.CUSTOMER_SESSION_SECRET;
        } else {
            process.env.CUSTOMER_SESSION_SECRET =
                previousCustomerSecret;
        }
    });
    
    const account = { id: 7, username: 'cashier', cashier_id: 2, cashier_name: 'Test Cashier', role: 'cashier', active: true,
        password_hash: await argon2.hash('a long test password') };
    let unavailable = false;
    t.mock.method(pool, 'query', async (sql, params) => {
        if (unavailable) throw new Error('Database unavailable');
        if (sql.includes('WHERE username')) return { rows: params[0] === account.username ? [account] : [] };
        if (sql.includes('staff_accounts')) {
            const { password_hash, active, ...publicUser } = account;
            return { rows: active ? [publicUser] : [] };
        }
        if (sql.includes('menu_items')) return { rows: [{ menu_item_id: 1, item_name: 'Tea', base_price: '4.00' }] };
        throw new Error('Unexpected query');
    });
    const orderPath = require.resolve('../services/createOrder');
    require(orderPath);
    const originalOrder = require.cache[orderPath].exports;
    let submitted;
    require.cache[orderPath].exports = async input => { submitted = input; return { orderId: 42, total: '4.32' }; };
    t.after(() => { require.cache[orderPath].exports = originalOrder; });
    const createApp = require('../app');
    const store = new session.MemoryStore();
    const app = createApp({ sessionStore: store });
    app.locals.reactAssets = () => ({ dev: false, script: '/react/test.js', styles: [] });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port;
    let cookie = '';
    async function request(path, options = {}) {
        const response = await fetch(base + path, { redirect: 'manual', ...options,
            headers: { Cookie: cookie, ...options.headers } });
        const nextCookie = response.headers.get('set-cookie');
        if (nextCookie) cookie = nextCookie.split(';')[0];
        return response;
    }
    function post(body, token) { return { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-CSRF-Token': token } : {}) }, body: JSON.stringify(body) }; }
    assert.equal((await request('/cashier')).headers.get('location'), '/login?role=cashier');
    assert.equal((await request('/cashier/menu')).status, 401);
    assert.equal((await request('/cashier/orders', post({}))).status, 401);
    assert.equal((await request('/cashier/orders')).status, 401);
    assert.equal((await request('/cashier/orders/42/cancel', post({}))).status, 401);
    assert.equal((await request('/api/orders', post({ cashierId: 999 }))).status, 404,
        'Legacy checkout must not provide an unprotected alternative');
    const hub = await request('/');
    assert.equal(hub.status, 200);
    assert.match(await hub.text(), /id="root"/);
    assert.match(await (await request('/login')).text(), /id="root"/);
    const anonymous = await (await request('/auth/me')).json();
    const oldCookie = cookie;
    assert.equal(anonymous.user, null);
    assert.equal((await request('/auth/login', post({ username: 'cashier', password: 'a long test password' }))).status, 403);
    assert.equal((await request('/auth/login', post({ username: 'cashier', password: 'wrong' }, anonymous.csrfToken))).status, 401);
    assert.equal((await request('/auth/login', post({ username: 'unknown', password: 'wrong' }, anonymous.csrfToken))).status, 401);
    assert.equal((await request('/auth/login', post({ username: 'cashier', password: 'a long test password' }, anonymous.csrfToken))).status, 200);
    assert.notEqual(cookie, oldCookie, 'Login rotates the session');
    const current = await (await request('/auth/me')).json();
    assert.equal(current.user.cashier_id, 2);
    assert.equal(current.user.password_hash, undefined);
    assert.equal((await request('/cashier/orders/42/cancel', post({}))).status, 403);
    assert.equal((await request('/cashier/orders/not-an-id/cancel', post({}, current.csrfToken))).status, 400);
    assert.equal((await request('/cashier')).status, 200);
    assert.equal((await request('/cashier/menu')).status, 200);
    assert.equal((await request('/cashier/orders', post({}))).status, 403);
    assert.equal((await request('/cashier/orders', post({}, anonymous.csrfToken))).status, 403);
    assert.equal((await request('/cashier/orders', post({ cashierId: 999, items: [{ itemId: 1, quantity: 1 }] }, current.csrfToken))).status, 201);
    assert.equal(submitted.cashierId, 2, 'Browser cannot choose another cashier');
    account.role = 'manager';
    assert.equal((await request('/cashier/orders/42/cancel', post({}, current.csrfToken))).status, 403);
    assert.equal((await request('/cashier/menu')).status, 403);
    assert.equal((await request('/cashier/orders', post({}, current.csrfToken))).status, 403);
    account.role = 'cashier'; account.active = false;
    assert.equal((await request('/cashier/menu')).status, 401);
    account.active = true;
    unavailable = true; t.mock.method(console, 'error', () => {});
    assert.equal((await request('/cashier/menu')).status, 500);
    unavailable = false;
    const authenticatedCookie = cookie;
    assert.equal((await request('/auth/logout', post({}, current.csrfToken))).status, 200);
    cookie = authenticatedCookie;
    assert.equal((await request('/cashier/menu')).status, 401, 'Logged out session cannot be reused');
    cookie = oldCookie;
    assert.equal((await request('/cashier/menu')).status, 401, 'Pre-login session cannot be reused');
    const fresh = await (await request('/auth/me')).json();
    for (let i = 0; i < 12; i++) {
        const result = await request('/auth/login', post({ username: 'cashier', password: 'wrong' }, fresh.csrfToken));
        if (i === 11) assert.equal(result.status, 429, 'Repeated login attempts are limited');
    }
});

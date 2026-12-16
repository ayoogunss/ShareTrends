const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const session = require('express-session');
const argon2 = require('argon2');
const pool = require('../database/db');

test('manager login, role isolation, CSRF, disabled accounts and logout', async t => {
    const previousStaffSecret = process.env.SESSION_SECRET;
    const previousCustomerSecret =
        process.env.CUSTOMER_SESSION_SECRET;

    process.env.SESSION_SECRET =
        'manager-test-secret-at-least-32-characters';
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
    
    
    const manager = { id: 1, username: 'manager1', role: 'manager', active: true, cashier_id: null,
        password_hash: await argon2.hash('a long manager password') };
    t.mock.method(pool, 'query', async sql => {
        if (sql.includes('WHERE username')) return { rows: [manager] };
        if (sql.includes('staff_accounts')) {
            const { password_hash, active, ...user } = manager;
            return { rows: active ? [user] : [] };
        }
        assert.fail('Authorization must prevent unexpected database access');
    });
    const controller = require('../controllers/managerController');
    let calls = 0;
    for (const name of Object.keys(controller)) t.mock.method(controller, name, (req, res) => { calls++; res.json({ success: true }); });
    const app = require('../app')({ sessionStore: new session.MemoryStore() });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;
    let cookie = '';
    async function request(path, method = 'GET', token, body = {}) {
        const response = await fetch(base + path, { method, redirect: 'manual', headers: {
            Cookie: cookie, Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { 'X-CSRF-Token': token } : {})
        }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) });
        if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
        return response;
    }
    const writes = ['inventory/add', 'inventory/update', 'inventory/delete', 'employee/add', 'employee/update',
        'employee/delete', 'menu/add', 'menu/update', 'menu/retire', 'menu/restore', 'menu/seasonal/add', 'menu/ingredient/add'];
    for (const path of ['', '/reports', '/x-report']) assert.equal((await request('/manager' + path)).status, 401);
    for (const path of writes) assert.equal((await request('/manager/' + path, 'POST')).status, 401);
    const page = await fetch(base + '/manager', { redirect: 'manual', headers: { Accept: 'text/html' } });
    assert.equal(page.headers.get('location'), '/login?role=manager');
    assert.equal(calls, 0);
    const anon = await (await request('/auth/me')).json();
    const oldCookie = cookie;
    const login = await request('/auth/login', 'POST', anon.csrfToken, { username: 'manager1', password: 'a long manager password' });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).redirectTo, '/manager');
    assert.notEqual(cookie, oldCookie);
    const current = await (await request('/auth/me')).json();
    assert.equal(current.user.role, 'manager');
    assert.equal(current.user.password_hash, undefined);
    assert.equal((await request('/cashier/menu')).status, 403);
    assert.equal((await request('/cashier/orders', 'POST', current.csrfToken)).status, 403);
    for (const path of writes) {
        assert.equal((await request('/manager/' + path, 'POST')).status, 403);
        assert.equal((await request('/manager/' + path, 'POST', current.csrfToken)).status, 200);
    }
    for (const path of ['', '/reports', '/x-report']) assert.equal((await request('/manager' + path)).status, 200);
    manager.role = 'cashier'; manager.cashier_id = 2;
    for (const path of writes) assert.equal((await request('/manager/' + path, 'POST', current.csrfToken)).status, 403);
    assert.equal((await request('/manager')).status, 403);
    manager.role = 'manager'; manager.cashier_id = null; manager.active = false;
    assert.equal((await request('/manager')).status, 401);
    manager.active = true;
    const savedCookie = cookie;
    assert.equal((await request('/auth/logout', 'POST', current.csrfToken)).status, 200);
    cookie = savedCookie;
    assert.equal((await request('/manager')).status, 401);
});

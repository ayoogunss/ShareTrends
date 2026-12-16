const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const session = require('express-session');
const argon2 = require('argon2');
const pool = require('../database/db');

test('customer registration, login, lockout, sessions and logout', async (t) => {
    const previousStaffSecret = process.env.SESSION_SECRET;
    const previousCustomerSecret =
        process.env.CUSTOMER_SESSION_SECRET;

    process.env.SESSION_SECRET =
        'staff-test-secret-at-least-32-characters';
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

    const customers = [];
    let nextCustomerId = 1;

    t.mock.method(pool, 'query', async (sql, parameters) => {
        if (sql.includes('INSERT INTO customers')) {
            const [
                firstName,
                lastName,
                phoneNumber,
                pinHash
            ] = parameters;

            if (
                customers.some(
                    (customer) =>
                        customer.phone_number === phoneNumber
                )
            ) {
                const error = new Error('duplicate phone');
                error.code = '23505';
                throw error;
            }

            const customer = {
                customer_id: nextCustomerId++,
                first_name: firstName,
                last_name: lastName,
                phone_number: phoneNumber,
                pin_hash: pinHash,
                points_balance: 0,
                is_active: true,
                failed_pin_attempts: 0,
                locked_until: null
            };

            customers.push(customer);

            return {
                rows: [{
                    customer_id: customer.customer_id,
                    first_name: customer.first_name,
                    last_name: customer.last_name,
                    phone_number: customer.phone_number,
                    points_balance: customer.points_balance
                }]
            };
        }

        if (
            sql.includes('FROM customers') &&
            sql.includes('customer_id = $1')
        ) {
            const customer = customers.find(
                (item) =>
                    item.customer_id === parameters[0] &&
                    item.is_active
            );

            if (!customer) {
                return { rows: [] };
            }

            return {
                rows: [{
                    customer_id: customer.customer_id,
                    first_name: customer.first_name,
                    last_name: customer.last_name,
                    phone_number: customer.phone_number,
                    points_balance: customer.points_balance
                }]
            };
        }

        assert.fail(`Unexpected pool query: ${sql}`);
    });

    const client = {
        async query(sql, parameters = []) {
            if (
                sql === 'BEGIN' ||
                sql === 'COMMIT' ||
                sql === 'ROLLBACK'
            ) {
                return { rows: [] };
            }

            if (
                sql.includes('WHERE phone_number = $1') &&
                sql.includes('FOR UPDATE')
            ) {
                const customer = customers.find(
                    (item) =>
                        item.phone_number === parameters[0]
                );

                if (!customer) {
                    return { rows: [] };
                }

                return {
                    rows: [{
                        ...customer,
                        is_locked:
                            customer.locked_until !== null &&
                            customer.locked_until > new Date()
                    }]
                };
            }

            if (sql.includes('failed_pin_attempts = $2')) {
                const customer = customers.find(
                    (item) =>
                        item.customer_id === parameters[0]
                );

                customer.failed_pin_attempts = parameters[1];
                customer.locked_until =
                    parameters[1] >= parameters[2]
                        ? new Date(
                            Date.now() +
                            parameters[3] * 60 * 1000
                        )
                        : null;

                return { rows: [], rowCount: 1 };
            }

            if (sql.includes('failed_pin_attempts = 0')) {
                const customer = customers.find(
                    (item) =>
                        item.customer_id === parameters[0]
                );

                customer.failed_pin_attempts = 0;
                customer.locked_until = null;

                return { rows: [], rowCount: 1 };
            }

            assert.fail(`Unexpected client query: ${sql}`);
        },

        release() {}
    };

    t.mock.method(pool, 'connect', async () => client);

    const customerStore = new session.MemoryStore();
    const app = require('../app')({
        customerSessionStore: customerStore
    });

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    t.after(() => new Promise((resolve) => {
        server.close(resolve);
    }));

    const base =
        `http://127.0.0.1:${server.address().port}`;

    let cookie = '';

    async function request(
        path,
        method = 'GET',
        csrfToken,
        body
    ) {
        const response = await fetch(base + path, {
            method,
            redirect: 'manual',
            headers: {
                Accept: 'application/json',
                ...(cookie ? { Cookie: cookie } : {}),
                ...(csrfToken
                    ? { 'X-CSRF-Token': csrfToken }
                    : {}),
                ...(body
                    ? { 'Content-Type': 'application/json' }
                    : {})
            },
            ...(body
                ? { body: JSON.stringify(body) }
                : {})
        });

        const setCookie = response.headers.get('set-cookie');

        if (setCookie) {
            cookie = setCookie.split(';')[0];
        }

        return response;
    }

    const anonymous = await (
        await request('/customer-auth/me')
    ).json();

    assert.equal(anonymous.customer, null);
    assert.match(anonymous.csrfToken, /^[a-f0-9]{64}$/);

    const cookieBeforeRegistration = cookie;

    const mismatch = await request(
        '/customer-auth/register',
        'POST',
        anonymous.csrfToken,
        {
            firstName: 'Ada',
            lastName: 'Lovelace',
            phoneNumber: '(979) 555-0123',
            pin: '123456',
            pinConfirmation: '654321'
        }
    );

    assert.equal(mismatch.status, 400);
    assert.equal(customers.length, 0);

    const registration = await request(
        '/customer-auth/register',
        'POST',
        anonymous.csrfToken,
        {
            firstName: ' Ada ',
            lastName: 'Lovelace',
            phoneNumber: '(979) 555-0123',
            pin: '123456',
            pinConfirmation: '123456'
        }
    );

    assert.equal(registration.status, 201);

    const registrationBody = await registration.json();

    assert.notEqual(cookie, cookieBeforeRegistration);
    assert.equal(registrationBody.customer.first_name, 'Ada');
    assert.equal(
        registrationBody.customer.phone_number,
        '+19795550123'
    );
    assert.equal(registrationBody.customer.points_balance, 0);
    assert.equal(registrationBody.customer.pin_hash, undefined);
    assert.notEqual(customers[0].pin_hash, '123456');
    assert.equal(
        await argon2.verify(customers[0].pin_hash, '123456'),
        true
    );

    const current = await (
        await request('/customer-auth/me')
    ).json();

    assert.equal(current.customer.customer_id, 1);
    assert.equal(current.customer.pin_hash, undefined);

    const authenticatedCookie = cookie;

    const logout = await request(
        '/customer-auth/logout',
        'POST',
        registrationBody.csrfToken
    );

    assert.equal(logout.status, 200);

    // Reusing the old cookie must not restore the destroyed session.
    cookie = authenticatedCookie;

    const afterLogout = await (
        await request('/customer-auth/me')
    ).json();

    assert.equal(afterLogout.customer, null);

    const duplicate = await request(
        '/customer-auth/register',
        'POST',
        afterLogout.csrfToken,
        {
            firstName: 'Another',
            lastName: 'Customer',
            phoneNumber: '979-555-0123',
            pin: '222222',
            pinConfirmation: '222222'
        }
    );

    assert.equal(duplicate.status, 409);

    let expectedLoginError;

    for (let attempt = 1; attempt <= 5; attempt += 1) {
        const response = await request(
            '/customer-auth/login',
            'POST',
            afterLogout.csrfToken,
            {
                phoneNumber: '9795550123',
                pin: '000000'
            }
        );

        assert.equal(response.status, 401);
        const body = await response.json();
        expectedLoginError ||= body.error;
        assert.equal(body.error, expectedLoginError);
    }

    assert.equal(customers[0].failed_pin_attempts, 5);
    assert.ok(customers[0].locked_until > new Date());

    const unknown = await request(
        '/customer-auth/login',
        'POST',
        afterLogout.csrfToken,
        {
            phoneNumber: '9795559999',
            pin: '000000'
        }
    );

    assert.equal(unknown.status, 401);
    assert.equal(
        (await unknown.json()).error,
        expectedLoginError
    );

    const locked = await request(
        '/customer-auth/login',
        'POST',
        afterLogout.csrfToken,
        {
            phoneNumber: '9795550123',
            pin: '123456'
        }
    );

    assert.equal(locked.status, 401);
    assert.equal(
        (await locked.json()).error,
        expectedLoginError
    );

    // Simulate the database lockout period expiring.
    customers[0].locked_until = new Date(Date.now() - 1000);

    const login = await request(
        '/customer-auth/login',
        'POST',
        afterLogout.csrfToken,
        {
            phoneNumber: '9795550123',
            pin: '123456'
        }
    );

    assert.equal(login.status, 200);

    const loginBody = await login.json();

    assert.equal(loginBody.customer.customer_id, 1);
    assert.equal(loginBody.customer.pin_hash, undefined);
    assert.equal(customers[0].failed_pin_attempts, 0);
    assert.equal(customers[0].locked_until, null);

    await new Promise((resolve, reject) => {
        customerStore.clear((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });

    const afterExpiration = await (
        await request('/customer-auth/me')
    ).json();

    assert.equal(afterExpiration.customer, null);
});
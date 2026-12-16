const crypto = require('node:crypto');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const pool = require('../database/db');

const CUSTOMER_SESSION_MAX_AGE = 15 * 60 * 1000;

function customerSessionMiddleware(store) {
    const secret = process.env.CUSTOMER_SESSION_SECRET;

    if (!secret || secret.length < 32) {
        throw new Error(
            'Set CUSTOMER_SESSION_SECRET to at least 32 random characters.'
        );
    }

    return session({
        name: 'customer.sid',
        secret,
        store: store || new PgStore({
            pool,
            tableName: 'staff_sessions'
        }),
        resave: false,
        saveUninitialized: false,
        rolling: false,
        cookie: {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: CUSTOMER_SESSION_MAX_AGE
        }
    });
}

async function loadCustomer(req, res, next) {
    res.set('Cache-Control', 'no-store');

    if (!req.session.customerId) {
        return next();
    }

    try {
        const { rows } = await pool.query(
            `SELECT customer_id,
                    first_name,
                    last_name,
                    phone_number,
                    points_balance
             FROM customers
             WHERE customer_id = $1
               AND is_active = TRUE`,
            [req.session.customerId]
        );

        req.customer = rows[0];
        next();
    } catch (error) {
        next(error);
    }
}

function requireCustomer(req, res, next) {
    if (!req.customer) {
        return res.status(401).json({
            error: 'Please sign in to your rewards account.'
        });
    }

    next();
}

function customerCsrfToken(req) {
    if (!req.session.customerCsrfToken) {
        req.session.customerCsrfToken =
            crypto.randomBytes(32).toString('hex');
    }

    return req.session.customerCsrfToken;
}

function requireCustomerCsrf(req, res, next) {
    const expected = req.session.customerCsrfToken;
    const received = req.get('X-CSRF-Token');

    if (
        !expected ||
        !received ||
        !/^[a-f0-9]{64}$/.test(received) ||
        !crypto.timingSafeEqual(
            Buffer.from(received),
            Buffer.from(expected)
        )
    ) {
        return res.status(403).json({
            error:
                'Session verification failed. Reload the page and try again.'
        });
    }

    next();
}

module.exports = {
    customerSessionMiddleware,
    loadCustomer,
    requireCustomer,
    customerCsrfToken,
    requireCustomerCsrf
};
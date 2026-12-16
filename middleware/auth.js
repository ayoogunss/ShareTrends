const crypto = require('node:crypto');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const pool = require('../database/db');
const { permissions } = require('../services/staffPermissions');

function sessionMiddleware(store) {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) throw new Error('Set SESSION_SECRET to at least 32 random characters.');
    return session({
        name: 'pos.sid', secret,
        store: store || new PgStore({ pool, tableName: 'staff_sessions' }),
        resave: false, saveUninitialized: false,
        cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
    });
}

async function loadUser(req, res, next) {
    res.set('Cache-Control', 'no-store');
    if (!req.session.userId) return next();
    try {
        const { rows } = await pool.query(
            `SELECT a.id, a.username, a.role, a.additional_permissions, a.cashier_id, c.cashier_name
             FROM staff_accounts a LEFT JOIN cashiers c ON c.cashier_id = a.cashier_id
             WHERE a.id = $1 AND a.active = TRUE`, [req.session.userId]);
        req.user = rows[0];
        if (req.user) req.user.permissions = permissions(req.user);
        next();
    } catch (error) { next(error); }
}

function requireCashier(req, res, next) {
    if (!req.user) {
        if (req.method === 'GET' && req.path === '/') return res.redirect('/login?role=cashier');
        return res.status(401).json({ error: 'Please sign in.' });
    }
    if (!permissions(req.user).includes('cashier')) return res.status(403).json({ error: 'Cashier access required.' });
    next();
}

function csrfToken(req) {
    return req.session.csrfToken ||= crypto.randomBytes(32).toString('hex');
}

function requireManager(req, res, next) {
    if (!req.user) {
        if (req.method === 'GET' && !req.get('Accept')?.includes('application/json')) {
            return res.redirect('/login?role=manager');
        }
        return res.status(401).json({ error: 'Please sign in.' });
    }
    if (!permissions(req.user).includes('manager')) return res.status(403).json({ error: 'Manager access required.' });
    next();
}

function requireCsrf(req, res, next) {
    const expected = req.session.csrfToken;
    const received = req.get('X-CSRF-Token');
    if (!expected || !received || !/^[a-f0-9]{64}$/.test(received) ||
        !crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected))) {
        return res.status(403).json({ error: 'Session verification failed. Reload the page and try again.' });
    }
    next();
}

module.exports = { sessionMiddleware, loadUser, requireCashier, requireManager, csrfToken, requireCsrf };

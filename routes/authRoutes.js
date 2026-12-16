const router = require('express').Router();
const argon2 = require('argon2');
const { rateLimit } = require('express-rate-limit');
const pool = require('../database/db');
const { csrfToken, requireCsrf } = require('../middleware/auth');
const { permissions, destination } = require('../services/staffPermissions');
const google = require('../services/googleAuth');
router.use(require('./googleAuthRoutes')());

router.get('/me', (req, res) => res.json({ user: req.user || null, csrfToken: csrfToken(req), googleEnabled: google.configured() }));
router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10,
    standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many login attempts. Try again in 15 minutes.' }
}), requireCsrf, async (req, res, next) => {
    try {
        const { username, password } = req.body || {};
        if (typeof username !== 'string' || typeof password !== 'string' || username.length > 100 || password.length > 1024) {
            return res.status(401).json({ error: 'Invalid username or password.' });
        }
        const { rows } = await pool.query('SELECT * FROM staff_accounts WHERE username = $1', [username.trim().toLowerCase()]);
        const account = rows[0];
        // Verify a dummy hash for unknown usernames to avoid a fast account-existence check.
        const hash = account?.password_hash || await dummyHash;
        const valid = await argon2.verify(hash, password);
        if (!valid || !account?.active) return res.status(401).json({ error: 'Invalid username or password.' });
        if (!permissions(account).length) {
            return res.status(403).json({ error: 'Staff access required.' });
        }
        req.session.regenerate(error => {
            if (error) return next(error);
            req.session.userId = account.id;
            csrfToken(req);
            req.session.save(error => error ? next(error) : res.json({ success: true, redirectTo: destination(account) }));
        });
    } catch (error) { next(error); }
});
const dummyHash = argon2.hash(require('node:crypto').randomBytes(32), { type: argon2.argon2id });

router.post('/logout', requireCsrf, (req, res, next) => {
    req.session.destroy(error => {
        if (error) return next(error);
        res.clearCookie('pos.sid', { path: '/' });
        res.json({ success: true });
    });
});
module.exports = router;

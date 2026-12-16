const crypto = require('node:crypto');
const google = require('../services/googleAuth');
const { csrfToken } = require('../middleware/auth');
const { destination } = require('../services/staffPermissions');

module.exports = function createGoogleRoutes(provider = google) {
    const router = require('express').Router();
    router.get('/google', async (req, res) => {
        try {
            const client = provider.createClient();
            const verifier = crypto.randomBytes(32).toString('base64url');
            const state = crypto.randomBytes(32).toString('hex');
            const nonce = crypto.randomBytes(32).toString('hex');
            const preferredRole = ['cashier', 'manager'].includes(req.query.role) ? req.query.role : null;
            req.session.googleLogin = { state, nonce, verifier, preferredRole, expires: Date.now() + 10 * 60 * 1000 };
            const url = client.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state, nonce,
                prompt: 'select_account', code_challenge_method: 'S256',
                code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url') });
            req.session.save(error => error ? res.redirect('/login?error=google_unavailable') : res.redirect(url));
        } catch { res.redirect('/login?error=google_unavailable'); }
    });
    router.get('/google/callback', async (req, res) => {
        const pending = req.session.googleLogin;
        delete req.session.googleLogin;
        try {
            await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
            if (!pending || pending.expires <= Date.now() || typeof req.query.state !== 'string' ||
                !/^[a-f0-9]{64}$/.test(req.query.state) ||
                !crypto.timingSafeEqual(Buffer.from(req.query.state), Buffer.from(pending.state))) {
                return res.redirect('/login?error=google_failed');
            }
            if (req.query.error || typeof req.query.code !== 'string') return res.redirect('/login?error=google_failed');
            const client = provider.createClient();
            const { tokens } = await client.getToken({ code: req.query.code, codeVerifier: pending.verifier });
            if (!tokens.id_token) throw new Error('Missing identity token');
            // The library validates signature, issuer, expiry, and audience.
            const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID });
            const payload = ticket.getPayload();
            if (!payload || payload.nonce !== pending.nonce) throw new Error('Invalid nonce');
            const account = await provider.resolveAccount(payload);
            if (!account) return res.redirect('/login?error=google_denied');
            await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
            req.session.userId = account.id;
            csrfToken(req);
            await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
            return res.redirect(destination(account, pending.preferredRole));
        } catch {
            // Never log Google tokens, codes, or client secrets.
            return res.redirect('/login?error=google_failed');
        }
    });
    return router;
};

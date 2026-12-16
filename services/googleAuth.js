const { OAuth2Client } = require('google-auth-library');
const pool = require('../database/db');
const { permissions } = require('./staffPermissions');

function configured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_CALLBACK_URL);
}
function createClient() {
    if (!configured()) throw new Error('Google sign-in is not configured.');
    const callback = new URL(process.env.GOOGLE_CALLBACK_URL);
    if (callback.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && callback.protocol === 'http:' && callback.hostname === 'localhost')) {
        throw new Error('Google callback requires HTTPS (or localhost for development).');
    }
    return new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, callback.href);
}

async function resolveAccount(payload, database = pool) {
    if (!payload || payload.email_verified !== true || typeof payload.email !== 'string' || typeof payload.sub !== 'string' || !payload.sub) return null;
    const client = await database.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `SELECT a.*, g.google_sub FROM google_staff_identities g
             JOIN staff_accounts a ON a.id = g.account_id
             WHERE g.google_sub = $1 OR (g.google_sub IS NULL AND g.approved_email = $2)
             FOR UPDATE OF g, a`, [payload.sub, payload.email.toLowerCase()]);
        const account = rows[0];
        if (!account?.active || !permissions(account).length) { await client.query('ROLLBACK'); return null; }
        if (!account.google_sub) {
            // Google must be authoritative for the email used for initial linking.
            if (!payload.email.toLowerCase().endsWith('@gmail.com') && !payload.hd) { await client.query('ROLLBACK'); return null; }
            await client.query('UPDATE google_staff_identities SET google_sub = $1 WHERE account_id = $2 AND google_sub IS NULL', [payload.sub, account.id]);
        }
        await client.query('COMMIT');
        return account;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
}
module.exports = { configured, createClient, resolveAccount };

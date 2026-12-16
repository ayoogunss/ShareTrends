const crypto = require('node:crypto');
const argon2 = require('argon2');
const pool = require('../database/db');
async function main() {
    const email = process.env.REVIEWER_EMAIL?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Set REVIEWER_EMAIL to the authorized reviewer email address.');
    }
    const cashierId = Number(process.argv[2]);
    if (!Number.isSafeInteger(cashierId) || cashierId < 1) throw new Error('Use npm run auth:approve-reveille -- EXISTING_UNUSED_CASHIER_ID');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const existing = await client.query('SELECT account_id FROM google_staff_identities WHERE approved_email = $1', [email]);
        if (existing.rows.length) {
            console.log('Reveille is already provisioned; existing permissions and active status were preserved.');
        } else {
            // A random discarded password makes this a Google-only account.
            const hash = await argon2.hash(crypto.randomBytes(48), { type: argon2.argon2id });
            const { rows } = await client.query(
                `INSERT INTO staff_accounts (username, password_hash, role, cashier_id, additional_permissions)
                 VALUES ('google_reveille', $1, 'cashier', $2, ARRAY['manager']) RETURNING id`, [hash, cashierId]);
            await client.query('INSERT INTO google_staff_identities (account_id, approved_email) VALUES ($1, $2)',
                [rows[0].id, email]);
            console.log('Approved reviewer for cashier and manager access.');
        }
        await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
}
main().catch(error => {
    console.error(error.code ? 'Provisioning failed. Run auth:setup-google and use an existing cashier ID not linked to another staff account.' : error.message);
    process.exitCode = 1;
}).finally(() => pool.end());

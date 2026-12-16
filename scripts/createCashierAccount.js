const argon2 = require('argon2');
const pool = require('../database/db');
async function main() {
    const [username, rawId] = process.argv.slice(2);
    const password = process.env.CASHIER_INITIAL_PASSWORD;
    const cashierId = Number(rawId);
    if (!username || !/^[a-zA-Z0-9._-]{3,100}$/.test(username) || !Number.isSafeInteger(cashierId) || cashierId < 1 || !password || password.length < 15 || password.length > 1024) {
        throw new Error('Use: npm run auth:create-cashier -- username cashierId; set CASHIER_INITIAL_PASSWORD to a unique password of 15–1024 characters first.');
    }
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await pool.query(`INSERT INTO staff_accounts (username, password_hash, role, cashier_id)
        VALUES ($1, $2, 'cashier', $3)`, [username.toLowerCase(), hash, cashierId]);
    console.log('Cashier account created.');
}
main().catch(error => {
    console.error(error.code ? 'Account creation failed. Verify the cashier ID exists and the username/cashier has no account already.' : error.message);
    process.exitCode = 1;
}).finally(() => pool.end());

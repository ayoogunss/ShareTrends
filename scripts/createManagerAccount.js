const argon2 = require('argon2');
const pool = require('../database/db');

async function main() {
    const [username] = process.argv.slice(2);
    const password = process.env.MANAGER_INITIAL_PASSWORD;
    if (!username || !/^[a-zA-Z0-9._-]{3,100}$/.test(username) || !password || password.length < 15 || password.length > 1024) {
        throw new Error('Use: npm run auth:create-manager -- username; set MANAGER_INITIAL_PASSWORD to a unique password of 15–1024 characters first.');
    }
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await pool.query(`INSERT INTO staff_accounts (username, password_hash, role)
        VALUES ($1, $2, 'manager')`, [username.toLowerCase(), hash]);
    console.log('Manager account created.');
}
main().catch(error => {
    console.error(error.code ? 'Account creation failed. Check database setup and choose a username that is not already in use.' : error.message);
    process.exitCode = 1;
}).finally(() => pool.end());

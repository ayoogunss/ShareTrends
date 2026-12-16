const crypto = require('node:crypto');
const argon2 = require('argon2');
const pool = require('../database/db');

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 1;

const dummyHash = argon2.hash(
    crypto.randomBytes(32),
    { type: argon2.argon2id }
);

function failure(status, message) {
    return Object.assign(new Error(message), { status });
}

function normalizePhone(value) {
    if (typeof value !== 'string' || value.length > 40) {
        return null;
    }

    let digits = value.replace(/\D/g, '');

    if (digits.length === 11 && digits.startsWith('1')) {
        digits = digits.slice(1);
    }

    if (digits.length !== 10) {
        return null;
    }

    return `+1${digits}`;
}

function normalizeName(value) {
    if (typeof value !== 'string') {
        return null;
    }

    const trimmed = value.trim();

    if (
        !trimmed ||
        /[\u0000-\u001f\u007f]/.test(trimmed)
    ) {
        return null;
    }

    const normalized = trimmed.replace(/\s+/g, ' ');

    if (Array.from(normalized).length > 50) {
        return null;
    }

    return normalized;
}

async function registerCustomer(
    {
        firstName,
        lastName,
        phoneNumber,
        pin,
        pinConfirmation
    },
    database = pool
) {
    const normalizedFirstName = normalizeName(firstName);
    const normalizedLastName = normalizeName(lastName);
    const normalizedPhone = normalizePhone(phoneNumber);

    if (!normalizedFirstName || !normalizedLastName) {
        throw failure(
            400,
            'Enter a valid first and last name.'
        );
    }

    if (!normalizedPhone) {
        throw failure(
            400,
            'Enter a valid 10-digit US phone number.'
        );
    }

    if (
        typeof pin !== 'string' ||
        !/^\d{6}$/.test(pin)
    ) {
        throw failure(
            400,
            'PIN must contain exactly six digits.'
        );
    }

    if (pin !== pinConfirmation) {
        throw failure(
            400,
            'PIN confirmation does not match.'
        );
    }

    const pinHash = await argon2.hash(pin, {
        type: argon2.argon2id
    });

    try {
        const { rows } = await database.query(
            `INSERT INTO customers (
                first_name,
                last_name,
                phone_number,
                pin_hash,
                points_balance,
                is_active
             )
             VALUES ($1, $2, $3, $4, 0, TRUE)
             RETURNING customer_id,
                       first_name,
                       last_name,
                       phone_number,
                       points_balance`,
            [
                normalizedFirstName,
                normalizedLastName,
                normalizedPhone,
                pinHash
            ]
        );

        return rows[0];
    } catch (error) {
        if (error.code === '23505') {
            throw failure(
                409,
                'A rewards account already uses this phone number.'
            );
        }

        throw error;
    }
}

async function authenticateCustomer(
    { phoneNumber, pin },
    database = pool
) {
    const normalizedPhone = normalizePhone(phoneNumber);

    /*
     * Use values that cannot match a stored normalized phone or valid PIN.
     * We still perform a database query and Argon2 verification so unknown
     * phone numbers do not take an obviously faster path.
     */
    const phoneForLookup = normalizedPhone || '__invalid_phone__';
    const pinForVerification =
        typeof pin === 'string' && /^\d{6}$/.test(pin)
            ? pin
            : crypto.randomBytes(32).toString('hex');

    const client = await database.connect();
    let transactionActive = false;
    let discardConnection = false;

    try {
        await client.query('BEGIN');
        transactionActive = true;

        const { rows } = await client.query(
            `SELECT customer_id,
                    first_name,
                    last_name,
                    phone_number,
                    pin_hash,
                    points_balance,
                    is_active,
                    failed_pin_attempts,
                    locked_until,
                    locked_until > CURRENT_TIMESTAMP AS is_locked
             FROM customers
             WHERE phone_number = $1
             FOR UPDATE`,
            [phoneForLookup]
        );

        const account = rows[0];
        const hash = account?.pin_hash || await dummyHash;
        const pinMatches = await argon2.verify(
            hash,
            pinForVerification
        );

        if (
            !account ||
            !account.is_active ||
            account.is_locked ||
            !pinMatches
        ) {
            /*
             * Only active, currently unlocked accounts accumulate failed
             * attempts. Expired lockouts begin again at one failed attempt.
             */
            if (
                account?.is_active &&
                !account.is_locked
            ) {
                const previousAttempts = account.locked_until
                    ? 0
                    : Number(account.failed_pin_attempts);

                const nextAttempts = previousAttempts + 1;

                await client.query(
                    `UPDATE customers
                     SET failed_pin_attempts = $2,
                         locked_until = CASE
                             WHEN $2 >= $3
                             THEN CURRENT_TIMESTAMP
                                + ($4::integer * INTERVAL '1 minute')
                             ELSE NULL
                         END
                     WHERE customer_id = $1`,
                    [
                        account.customer_id,
                        nextAttempts,
                        MAX_FAILED_ATTEMPTS,
                        LOCKOUT_MINUTES
                    ]
                );
            }

            await client.query('COMMIT');
            transactionActive = false;
            return null;
        }

        await client.query(
            `UPDATE customers
             SET failed_pin_attempts = 0,
                 locked_until = NULL
             WHERE customer_id = $1`,
            [account.customer_id]
        );

        await client.query('COMMIT');
        transactionActive = false;

        return {
            customer_id: account.customer_id,
            first_name: account.first_name,
            last_name: account.last_name,
            phone_number: account.phone_number,
            points_balance: account.points_balance
        };
    } catch (error) {
        if (transactionActive) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                discardConnection = true;
                console.error(
                    'Customer authentication rollback failed:',
                    rollbackError
                );
            }
        }

        throw error;
    } finally {
        client.release(discardConnection);
    }
}

module.exports = {
    MAX_FAILED_ATTEMPTS,
    LOCKOUT_MINUTES,
    normalizePhone,
    normalizeName,
    registerCustomer,
    authenticateCustomer
};
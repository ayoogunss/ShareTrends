CREATE TABLE IF NOT EXISTS staff_accounts (
    id SERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('cashier', 'manager')),
    cashier_id INTEGER UNIQUE REFERENCES cashiers(cashier_id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (role <> 'cashier' OR cashier_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS staff_sessions (
    sid VARCHAR PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_sessions_expire ON staff_sessions(expire);

BEGIN;
ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS additional_permissions TEXT[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS google_staff_identities (
    account_id INTEGER PRIMARY KEY REFERENCES staff_accounts(id),
    approved_email TEXT NOT NULL UNIQUE CHECK (approved_email = lower(approved_email)),
    google_sub TEXT UNIQUE
);
COMMIT;

CREATE TABLE IF NOT EXISTS cashier_order_tracking (
    order_id INTEGER PRIMARY KEY REFERENCES orders(order_id),
    account_id INTEGER NOT NULL REFERENCES staff_accounts(id),
    placed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    inventory_deductions JSONB NOT NULL,
    cancelled_at TIMESTAMPTZ,
    cancelled_by INTEGER REFERENCES staff_accounts(id),
    cancellation_reason TEXT,
    CHECK ((cancelled_at IS NULL AND cancelled_by IS NULL) OR
           (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS cashier_order_tracking_recent ON cashier_order_tracking(account_id, placed_at DESC);

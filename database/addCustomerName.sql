-- Add customer names to ShareTrends orders.
-- Nullable to preserve existing Cashier orders.

ALTER TABLE orders
ADD COLUMN IF NOT EXISTS customer_name VARCHAR(80);


const pool = require('./db');

async function createKioskCustomizationTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS kiosk_order_customizations (
            customization_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            order_id INTEGER NOT NULL
                REFERENCES orders(order_id) ON DELETE CASCADE,

            menu_item_id INTEGER NOT NULL
                REFERENCES menu_items(menu_item_id),

            quantity INTEGER NOT NULL CHECK (quantity > 0),

            ice_preference VARCHAR(30) NOT NULL,
            sugar_level VARCHAR(30) NOT NULL,
            temperature VARCHAR(20) NOT NULL,

            toppings JSONB NOT NULL DEFAULT '[]'::jsonb
                CHECK (jsonb_typeof(toppings) = 'array'),

            unit_price NUMERIC(10, 2) NOT NULL
                CHECK (unit_price >= 0)
        );

        CREATE INDEX IF NOT EXISTS idx_kiosk_customizations_order
            ON kiosk_order_customizations(order_id);
    `);
}

module.exports = createKioskCustomizationTable;

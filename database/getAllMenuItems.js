
const pool = require("./db");

/**
 * Retrieves all menu items from PostgreSQL.
 * Shared by Cashier and Customer Kiosk.
 */
async function getAllMenuItems(database = pool) {
    try {
        const result = await database.query(`
            SELECT
                menu_item_id,
                item_name,
                base_price,
                category
            FROM menu_items
            WHERE is_active = TRUE
            ORDER BY category, item_name
        `);

        return result.rows;
    } catch (error) {
        console.error("Error retrieving menu items:", error);
        throw error;
    }
}

module.exports = getAllMenuItems;

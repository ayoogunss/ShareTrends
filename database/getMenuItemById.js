
const pool = require("./db");

/**
 * Retrieves a menu item from PostgreSQL.
 *
 * Supports both:
 * Kiosk:   getMenuItemById(menuItemId, client)
 * Cashier: getMenuItemById(client, menuItemId)
 */
async function getMenuItemById(firstArg, secondArg) {
    let menuItemId;
    let client;

    if (firstArg && typeof firstArg.query === "function") {
        // Cashier: database client first
        client = firstArg;
        menuItemId = secondArg;
    } else {
        // Kiosk: menu item ID first
        menuItemId = firstArg;
        client = secondArg || pool;
    }

    const result = await client.query(
    "SELECT menu_item_id, item_name, base_price, category FROM menu_items WHERE menu_item_id = $1 AND is_active = TRUE FOR SHARE",
    [menuItemId]
);

    return result.rows[0] || null;
}

module.exports = getMenuItemById;

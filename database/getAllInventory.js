// database/getAllInventory.js
const db = require('./db'); // Adjust path to your db.js connection file

/**
 * Retrieves all inventory items, ordered by inventory ID.
 */
async function getAllInventory() {
    const sql = "SELECT inventory_id, item_name, amount_remaining, unit FROM inventory ORDER BY inventory_id;";
    const result = await db.query(sql);
    // Map rows to match property names nicely if needed
    return result.rows.map(row => ({
        id: row.inventory_id,
        name: row.item_name,
        amountRemaining: row.amount_remaining,
        unit: row.unit
    }));
}

/**
 * Inserts a new inventory item with an initial stock amount.
 */
async function addInventoryItem(name, amount, unit) {
    const sql = "INSERT INTO inventory (item_name, amount_remaining, unit) VALUES ($1, $2, $3);";
    const result = await db.query(sql, [name, amount, unit]);
    return result.rowCount > 0;
}

/**
 * Sets the current stock amount for the specified inventory item.
 */
async function updateInventoryAmount(inventoryId, newAmount) {
    const sql = "UPDATE inventory SET amount_remaining = $1 WHERE inventory_id = $2;";
    const result = await db.query(sql, [newAmount, inventoryId]);
    return result.rowCount > 0;
}

module.exports = {
    getAllInventory,
    addInventoryItem,
    updateInventoryAmount
};

/**
 * Inserts a purchased menu item into an order.
 * Shared by both Cashier and Kiosk checkout.
 *
 * The caller manages the PostgreSQL transaction.
 */
async function insertOrderItem(client, orderId, menuItemId, quantity, price) {
    const result = await client.query(
        `INSERT INTO order_items
            (order_id, menu_item_id, quantity, price)
         VALUES ($1, $2, $3, $4)
         RETURNING order_id, menu_item_id`,
        [orderId, menuItemId, quantity, price]
    );

    return result.rows[0];
}

module.exports = insertOrderItem;

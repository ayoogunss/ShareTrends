
/**
 * Creates a new order using an existing transaction client.
 * Supports both Cashier and Kiosk checkout.
 *
 * Kiosk:   insertOrder(client, cashierId, totalAmount)
 * Cashier: insertOrder(client, cashierId, tip, totalAmount)
 *
 * The caller manages BEGIN, COMMIT, and ROLLBACK.
 */
async function insertOrder(client, cashierId, tipOrTotal, totalAmount) {
    // Kiosk calls with 3 arguments, Cashier with 4.
    const tip = totalAmount === undefined ? "0.00" : tipOrTotal;
    const total = totalAmount === undefined ? tipOrTotal : totalAmount;

    const result = await client.query(
        `INSERT INTO orders (cashier_id, tip_amount, total_amount)
         VALUES ($1, $2, $3)
         RETURNING order_id`,
        [cashierId, tip, total]
    );

    return result.rows[0].order_id;
}

module.exports = insertOrder;

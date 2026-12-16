
/**
 * Saves one customized drink selection for a Kiosk order.
 *
 * The caller manages the PostgreSQL transaction.
 * Always use the same client that created the order.
 */
async function insertKioskCustomization(client, orderId, item) {
    const result = await client.query(
        `INSERT INTO kiosk_order_customizations (
            order_id,
            menu_item_id,
            quantity,
            ice_preference,
            sugar_level,
            temperature,
            toppings,
            unit_price
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
        RETURNING customization_id`,
        [
            orderId,
            item.menuItemId,
            item.quantity,
            item.ice,
            item.sugar,
            item.temperature,
            JSON.stringify(item.toppings),
            (item.unitPriceCents / 100).toFixed(2)
        ]
    );

    return result.rows[0].customization_id;
}

module.exports = insertKioskCustomization;
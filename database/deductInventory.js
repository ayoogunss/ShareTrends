
/**
 * Deduct inventory for both Cashier and Kiosk.
 *
 * Cashier: deductInventory(client, orderId)
 * Kiosk:   deductInventory(client, verifiedItems)
 *
 * The caller manages the PostgreSQL transaction.
 */
async function deductInventory(client, itemsOrOrderId) {
    // Cashier: use the order already saved in order_items.
    if (Number.isSafeInteger(itemsOrOrderId) && itemsOrOrderId > 0) {
        const orderId = itemsOrOrderId;

        // Reject ordered products that have no ingredient recipe.
        const missingRecipes = await client.query(
            `SELECT DISTINCT item.menu_item_id
             FROM order_items item
             WHERE item.order_id = $1
               AND NOT EXISTS (
                   SELECT 1
                   FROM menu_item_ingredients recipe
                   WHERE recipe.menu_item_id = item.menu_item_id
               )`,
            [orderId]
        );

        if (missingRecipes.rows.length > 0) {
            throw new Error("An ordered menu item has no ingredient recipe.");
        }

        // Lock inventory rows in a consistent order.
        const { rows } = await client.query(
            `SELECT inventory.inventory_id, required.amount
             FROM inventory
             JOIN (
                 SELECT recipe.inventory_id,
                        SUM(recipe.quantity_used * item.quantity) AS amount
                 FROM order_items item
                 JOIN menu_item_ingredients recipe
                   USING (menu_item_id)
                 WHERE item.order_id = $1
                 GROUP BY recipe.inventory_id
             ) required USING (inventory_id)
             ORDER BY inventory.inventory_id
             FOR UPDATE OF inventory`,
            [orderId]
        );

        if (rows.length === 0) {
            throw new Error("No ingredients found for this order.");
        }

        for (const row of rows) {
            const update = await client.query(
                `UPDATE inventory SET amount_remaining = amount_remaining - $1
                 WHERE inventory_id = $2
                   AND amount_remaining >= $1
                   AND $1 >= 0`,
                [row.amount, row.inventory_id]
            );

            if (update.rowCount !== 1) {
                throw Object.assign(
                    new Error("Insufficient inventory to complete this order."),
                    { status: 409 }
                );
            }
        }

        return rows;
    }

    // Kiosk: support the original verified-items interface.
    if (!Array.isArray(itemsOrOrderId) || itemsOrOrderId.length === 0) {
        throw new Error("No items supplied for inventory deduction.");
    }

    const items = itemsOrOrderId;

    // Make sure every menu item has an ingredient recipe.
    const recipeCheck = await client.query(
        `SELECT DISTINCT menu_item_id
         FROM menu_item_ingredients
         WHERE menu_item_id = ANY($1::integer[])`,
        [items.map((item) => item.menuItemId)]
    );

    const itemsWithRecipes = new Set(
        recipeCheck.rows.map((row) => row.menu_item_id)
    );

    for (const item of items) {
        if (!itemsWithRecipes.has(item.menuItemId)) {
            throw new Error(
                `Menu item ${item.menuItemId} has no ingredient recipe.`
            );
        }
    }

    // Aggregate all required ingredients.
    const { rows } = await client.query(
        `SELECT mi.inventory_id,
                SUM(mi.quantity_used * ordered.quantity)::numeric
                    AS total_required
         FROM menu_item_ingredients mi
         JOIN (
             SELECT x.menu_item_id,
                    SUM(x.quantity)::integer AS quantity
             FROM jsonb_to_recordset($1::jsonb)
                  AS x(menu_item_id integer, quantity integer)
             GROUP BY x.menu_item_id
         ) ordered ON mi.menu_item_id = ordered.menu_item_id
         GROUP BY mi.inventory_id
         ORDER BY mi.inventory_id`,
        [
            JSON.stringify(
                items.map((item) => ({
                    menu_item_id: item.menuItemId,
                    quantity: item.quantity
                }))
            )
        ]
    );

    if (rows.length === 0) {
        throw new Error("No ingredients found for this order.");
    }

    for (const row of rows) {
        const update = await client.query(
            `UPDATE inventory SET amount_remaining = amount_remaining - $1
             WHERE inventory_id = $2
               AND amount_remaining >= $1
               AND $1 >= 0`,
            [row.total_required, row.inventory_id]
        );

        if (update.rowCount !== 1) {
            throw Object.assign(
                new Error("Insufficient inventory to complete this order."),
                { status: 409 }
            );
        }
    }

    return rows;
}

module.exports = deductInventory;

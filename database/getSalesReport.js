// database/getSalesReport.js
const db = require('./db');

async function getSalesByItem(startDate, endDate) {
    if (!startDate || !endDate) {
        console.log("SalesReport Debug: Missing start or end date ->", { startDate, endDate });
        return [];
    }

    // Ensure dates are parsed correctly
    const startStr = typeof startDate === 'string' ? startDate.trim() : startDate;
    
    const endObj = new Date(endDate);
    endObj.setDate(endObj.getDate() + 1);
    const nextDayStr = endObj.toISOString().split('T')[0];

    console.log(`SalesReport Debug: Querying sales from ${startStr} 00:00:00 to ${nextDayStr} 00:00:00`);

    const sql = `
        SELECT
            mi.menu_item_id,
            mi.item_name,
            SUM(oi.quantity) AS quantity_sold,
            SUM(
                COALESCE(
                    (
                        SELECT SUM(kc.quantity * kc.unit_price)
                        FROM kiosk_order_customizations kc
                        WHERE kc.order_id = oi.order_id
                        AND kc.menu_item_id = oi.menu_item_id
                    ),
                    oi.quantity * oi.price
                )
            ) AS total_sales
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.order_id
        JOIN menu_items mi ON mi.menu_item_id = oi.menu_item_id
        WHERE o.order_time >= $1
          AND NOT EXISTS (SELECT 1 FROM cashier_order_tracking t WHERE t.order_id = o.order_id AND t.cancelled_at IS NOT NULL)
          AND o.order_time < $2
        GROUP BY mi.menu_item_id, mi.item_name
        ORDER BY total_sales DESC, mi.item_name;
    `;

    try {
        const result = await db.query(sql, [`${startStr} 00:00:00`, `${nextDayStr} 00:00:00`]);
        console.log(`SalesReport Debug: Found ${result.rows.length} sales rows.`);
        return result.rows.map(row => ({
            menuItemId: row.menu_item_id,
            itemName: row.item_name,
            quantitySold: parseInt(row.quantity_sold, 10),
            totalSales: row.total_sales
        }));
    } catch (err) {
        console.error("SalesReport SQL Error:", err);
        return [];
    }
}

module.exports = {
    getSalesByItem
};


const db = require('./db');

async function getOrderTrends(startDate, endDate) {
    if (!startDate || !endDate) {
        return [];
    }

    const sql = `
        SELECT
            DATE(o.order_time) AS order_date,
            COUNT(*)::integer AS order_count,
            COALESCE(SUM(o.total_amount), 0) AS total_sales
        FROM orders o
        WHERE o.order_time >= $1::date
          AND o.order_time < ($2::date + INTERVAL '1 day')
          AND NOT EXISTS (
              SELECT 1
              FROM cashier_order_tracking t
              WHERE t.order_id = o.order_id
                AND t.cancelled_at IS NOT NULL
          )
        GROUP BY DATE(o.order_time)
        ORDER BY order_date ASC;
    `;

    const result = await db.query(sql, [startDate, endDate]);

    return result.rows.map(row => ({
        date: row.order_date,
        orderCount: Number(row.order_count),
        totalSales: Number(row.total_sales)
    }));
}

module.exports = { getOrderTrends };

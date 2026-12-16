const pool = require('../database/db');
const failure = (status, message) => Object.assign(new Error(message), { status });

module.exports = async function cancelOrder(orderId, accountId, database = pool) {
    if (!Number.isSafeInteger(orderId) || orderId <= 0 || orderId > 2147483647) {
        throw failure(400, 'Invalid order ID.');
    }
    const client = await database.connect();
    let began = false;
    let discard = false;
    try {
        await client.query('BEGIN');
        began = true;
        // Serializes repeated/concurrent cancellation requests for this order.
        const { rows } = await client.query(
            `SELECT * FROM cashier_order_tracking WHERE order_id = $1 AND account_id = $2 FOR UPDATE`,
            [orderId, accountId]);
        const order = rows[0];
        if (!order) throw failure(404, 'Order not found for this account.');
        if (!order.cancelled_at) {
            // Evaluate after acquiring the lock, using database time, not browser time.
            const eligible = await client.query(
                `SELECT clock_timestamp() < placed_at + INTERVAL '5 minutes' AS eligible
                 FROM cashier_order_tracking WHERE order_id = $1`, [orderId]);
            if (!eligible.rows[0].eligible) throw failure(409, 'The five-minute cancellation window has closed.');
            const deductions = order.inventory_deductions;
            if (!Array.isArray(deductions) || deductions.length === 0) throw new Error('Missing inventory snapshot.');
            for (const item of [...deductions].sort((a, b) => a.inventory_id - b.inventory_id)) {
                const restored = await client.query(
                    `UPDATE inventory SET amount_remaining = amount_remaining + $1::numeric
                     WHERE inventory_id = $2 AND $1::numeric >= 0`, [item.amount, item.inventory_id]);
                if (restored.rowCount !== 1) throw new Error('Unable to restore inventory.');
            }
            await client.query(
                `UPDATE cashier_order_tracking SET cancelled_at = clock_timestamp(), cancelled_by = $2,
                 cancellation_reason = 'Cancelled by cashier within five-minute window'
                 WHERE order_id = $1`, [orderId, accountId]);
        }
        await client.query('COMMIT');
        began = false;
        return { orderId, status: 'cancelled' };
    } catch (error) {
        if (began) {
            try { await client.query('ROLLBACK'); }
            catch { discard = true; }
        }
        throw error;
    } finally { client.release(discard); }
};

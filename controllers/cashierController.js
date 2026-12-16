const getAllMenuItems = require('../database/getAllMenuItems');

const createOrder = require('../services/createOrder');

exports.checkout = async (req, res) => {
    try {
        res.status(201).json(await createOrder({ ...req.body, cashierId: req.user.cashier_id }, undefined, { accountId: req.user.id }));
    } catch (error) {
        if (!error.status) console.error('Unable to save order:', error);
        res.status(error.status || 500).json({
            error: error.status ? error.message : 'Unable to confirm the order. Check order history before retrying.'
        });
    }
};

exports.show = (req, res) => res.render('cashier');
exports.menu = async (req, res, next) => {
    try { res.json(await getAllMenuItems()); } catch (error) { next(error); }
};

exports.recentOrders = async (req, res, next) => {
    try {
        const { rows } = await require('../database/db').query(
            `SELECT t.order_id AS "orderId", o.total_amount AS total, t.placed_at AS "placedAt",
                    t.placed_at + INTERVAL '5 minutes' AS "cancelUntil", t.cancelled_at AS "cancelledAt",
                    clock_timestamp() AS "serverNow"
             FROM cashier_order_tracking t JOIN orders o USING (order_id)
             WHERE t.account_id = $1 AND t.placed_at >= clock_timestamp() - INTERVAL '24 hours'
             ORDER BY t.placed_at DESC, t.order_id DESC LIMIT 100`, [req.user.id]);
        res.json({ orders: rows });
    } catch (error) { next(error); }
};

exports.cancelOrder = async (req, res) => {
    try {
        if (!/^\d+$/.test(req.params.orderId)) return res.status(400).json({ error: 'Invalid order ID.' });
        res.json(await require('../services/cancelOrder')(Number(req.params.orderId), req.user.id));
    } catch (error) {
        if (!error.status) console.error('Cancellation failed:', error);
        res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to confirm cancellation. Refresh recent orders before retrying.' });
    }
};

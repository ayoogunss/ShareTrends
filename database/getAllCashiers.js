const pool = require('./db');

module.exports = async function getAllCashiers() {
    const { rows } = await pool.query(`
        SELECT cashier_id, cashier_name
        FROM cashiers
        ORDER BY cashier_name, cashier_id
    `);
    return rows;
};

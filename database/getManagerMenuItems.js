const pool = require('./db');

async function getManagerMenuItems(database = pool) {
    const result = await database.query(`
        SELECT menu_item_id AS id,
               item_name AS name,
               base_price AS price,
               category,
               is_active AS "isActive"
        FROM menu_items
        ORDER BY menu_item_id
    `);

    return result.rows.map(item => ({
        id: item.id,
        name: item.name,
        price: parseFloat(item.price || 0),
        category: item.category || 'MISC',
        isActive: item.isActive
    }));
}

module.exports = getManagerMenuItems;

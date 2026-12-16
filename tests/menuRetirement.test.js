const { test } = require('node:test');
const assert = require('node:assert/strict');
const getAllMenuItems = require('../database/getAllMenuItems');
const getMenuItemById = require('../database/getMenuItemById');
const getManagerMenuItems = require('../database/getManagerMenuItems');
const { setMenuItemActive } = require('../services/setMenuItemActive');

test('cashier and kiosk menu query only returns active items', async () => {
    let query;
    const database = {
        async query(sql) {
            query = sql;
            return { rows: [] };
        }
    };

    await getAllMenuItems(database);

    assert.match(query, /WHERE is_active = TRUE/);
});

test('retired items cannot be loaded for checkout from a stale selection', async () => {
    let query;
    const database = {
        async query(sql) {
            query = sql;
            return { rows: [] };
        }
    };

    assert.equal(await getMenuItemById(7, database), null);
    assert.match(query, /menu_item_id = \$1 AND is_active = TRUE/);
});

test('manager menu includes retirement state', async () => {
    const items = await getManagerMenuItems({
        async query() {
            return { rows: [{ id: 7, name: 'Tea', price: '4.50', category: null, isActive: false }] };
        }
    });

    assert.deepEqual(items, [{ id: 7, name: 'Tea', price: 4.5, category: 'MISC', isActive: false }]);
});

test('retiring and restoring an item only changes its active state', async () => {
    const queries = [];
    const values = [];
    const database = {
        async query(sql, parameters) {
            queries.push(sql);
            values.push(parameters);
            return { rowCount: 1 };
        }
    };

    await setMenuItemActive('7', false, database);
    await setMenuItemActive(7, true, database);

    assert.match(queries[0], /UPDATE menu_items[\s\S]*SET is_active = \$2/);
    assert.deepEqual(values, [[7, false], [7, true]]);
    assert.doesNotMatch(queries.join(' '), /DELETE/i);
});

test('changing availability validates the item id and reports missing items', async () => {
    await assert.rejects(() => setMenuItemActive('invalid', false, {
        query: async () => assert.fail('invalid IDs must not reach the database')
    }), error => error.status === 400);

    await assert.rejects(() => setMenuItemActive(99, true, {
        query: async () => ({ rowCount: 0 })
    }), error => error.status === 404);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const createOrder = require('../services/createOrder');

const order = { cashierId: 1, tip: '1.25', items: [{ itemId: 2, quantity: 2, price: '0.01' }] };
function database(options = {}) {
    const queries = [];
    const client = {
        async query(sql, values) {
            queries.push({ sql, values });
            if (sql.startsWith('SELECT cashier_id')) return { rows: options.noCashier ? [] : [{ cashier_id: 1 }] };
            if (sql.startsWith('SELECT menu_item_id')) return { rows: options.noItem ? [] : [{ base_price: '4.35' }] };
            if (sql.startsWith('INSERT INTO orders')) return { rows: [{ order_id: 42 }] };
            if (sql.startsWith('INSERT INTO order_items') && options.failWrite) throw new Error('Write failed');
            if (sql.includes('FOR UPDATE OF inventory')) return { rows: [{ inventory_id: 1, amount: '4' }, { inventory_id: 2, amount: '6' }] };
            if (sql.includes('UPDATE inventory SET')) return { rowCount: options.lowStock && values[1] === 2 ? 0 : 1 };
            return { rows: [] };
        },
        release() { this.released = true; }
    };
    return { queries, client, connect: async () => client };
}

test('server prices override client prices and all writes commit on one client', async () => {
    const db = database();
    assert.deepEqual(await createOrder(order, db), { orderId: 42, subtotal: '8.70', tax: '0.70', tip: '1.25', total: '10.65' });
    assert.deepEqual(db.queries.find(q => q.sql.startsWith('INSERT INTO order_items')).values, [42, 2, 2, '4.35']);
    assert.deepEqual(db.queries.find(q => q.sql.startsWith('INSERT INTO orders')).values, [1, '1.25', '10.65']);
    assert.equal(db.queries.filter(q => q.sql.includes('UPDATE inventory SET')).length, 2);
    assert.equal(db.queries[0].sql, 'BEGIN');
    assert.equal(db.queries.at(-1).sql, 'COMMIT');
    assert.equal(db.client.released, true);
});

test('invalid inputs fail before acquiring a connection', async () => {
    const db = { connect() { assert.fail('Invalid order connected to database'); } };
    for (const input of [undefined, {}, { ...order, cashierId: 0 }, { ...order, items: [] },
        { ...order, tip: '-1' }, { ...order, tip: '1.001' }, { ...order, tip: null },
        { ...order, items: [{ itemId: 2, quantity: 1.5 }] },
        { ...order, items: [{ itemId: 2, quantity: 1000 }] },
        { ...order, items: [order.items[0], order.items[0]] }]) {
        await assert.rejects(createOrder(input, db), { status: 400 });
    }
});

test('cashier checkout snapshots deducted inventory before committing', async () => {
    const db = database();
    await createOrder(order, db, { accountId: 7 });
    const snapshot = db.queries.find(q => q.sql.includes('INSERT INTO cashier_order_tracking'));
    assert.deepEqual(snapshot.values.slice(0, 2), [42, 7]);
    assert.deepEqual(JSON.parse(snapshot.values[2]), [{ inventory_id: 1, amount: '4' }, { inventory_id: 2, amount: '6' }]);
    assert.equal(db.queries.at(-1).sql, 'COMMIT');
});

for (const [name, options, expected] of [
    ['missing cashier', { noCashier: true }, { status: 400 }],
    ['missing item', { noItem: true }, { status: 400 }],
    ['insufficient stock after an earlier deduction', { lowStock: true }, { status: 409 }],
    ['database write failure', { failWrite: true }, /Write failed/]
]) {
    test(`${name} rolls back and releases the client`, async () => {
        const db = database(options);
        await assert.rejects(createOrder(order, db), expected);
        assert.equal(db.queries.at(-1).sql, 'ROLLBACK');
        assert.ok(!db.queries.some(q => q.sql === 'COMMIT'));
        assert.equal(db.client.released, true);
    });
}

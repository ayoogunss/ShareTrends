const { test } = require('node:test');
const assert = require('node:assert/strict');
const cancelOrder = require('../services/cancelOrder');

function database({ age = 0, failRestore = false, missing = false } = {}) {
    const queries = [];
    let cancelled = false;
    let lock = Promise.resolve();
    let restores = 0;
    return {
        queries, get restores() { return restores; },
        async connect() {
            let unlock;
            return {
                async query(sql, args) {
                    queries.push({ sql, args });
                    if (sql.includes('FOR UPDATE')) {
                        const previous = lock;
                        lock = new Promise(resolve => { unlock = resolve; });
                        await previous;
                        return { rows: missing || args[1] !== 7 ? [] : [{ cancelled_at: cancelled,
                            inventory_deductions: [{ inventory_id: 2, amount: '1.25' }, { inventory_id: 1, amount: '0.50' }] }] };
                    }
                    if (sql.includes(' AS eligible')) return { rows: [{ eligible: age < 300000 }] };
                    if (sql.startsWith('UPDATE inventory')) {
                        assert.match(sql, /amount_remaining \+ \$1::numeric/);
                        assert.match(sql, /\$1::numeric >= 0/);
                        if (failRestore) throw new Error('Restore failed');
                        restores++; return { rowCount: 1 };
                    }
                    if (sql.startsWith('UPDATE cashier_order_tracking')) cancelled = true;
                    if (sql === 'COMMIT' || sql === 'ROLLBACK') unlock?.();
                    return { rows: [] };
                },
                release() {}
            };
        }
    };
}

test('concurrent cancellation restores the original snapshot only once', async () => {
    const db = database({ age: 299999 });
    const results = await Promise.all([cancelOrder(42, 7, db), cancelOrder(42, 7, db)]);
    assert.deepEqual(results, [{ orderId: 42, status: 'cancelled' }, { orderId: 42, status: 'cancelled' }]);
    assert.equal(db.restores, 2, 'One restore for each of two ingredients, not twice per ingredient');
    assert.deepEqual(db.queries.filter(q => q.sql.startsWith('UPDATE inventory')).map(q => q.args), [['0.50', 1], ['1.25', 2]]);
    assert.equal(db.queries.filter(q => q.sql.startsWith('UPDATE cashier_order_tracking')).length, 1);
});

for (const age of [300000, 300001]) test(`cancellation at ${age}ms is rejected without inventory changes`, async () => {
    const db = database({ age });
    await assert.rejects(cancelOrder(42, 7, db), { status: 409 });
    assert.equal(db.restores, 0);
    assert.equal(db.queries.at(-1).sql, 'ROLLBACK');
    assert.match(db.queries.find(q => q.sql.includes(' AS eligible')).sql, /clock_timestamp\(\)/);
});

test('other accounts and missing orders cannot cancel', async () => {
    for (const [db, account] of [[database(), 8], [database({ missing: true }), 7]]) {
        await assert.rejects(cancelOrder(42, account, db), { status: 404 });
        assert.equal(db.restores, 0);
    }
});

test('restoration failures roll back cancellation', async () => {
    const db = database({ failRestore: true });
    await assert.rejects(cancelOrder(42, 7, db), /Restore failed/);
    assert.equal(db.queries.at(-1).sql, 'ROLLBACK');
    assert.ok(!db.queries.some(q => q.sql.startsWith('UPDATE cashier_order_tracking')));
});

test('invalid IDs are rejected before database access', async () => {
    for (const id of [0, -1, 1.5, NaN, 2147483648]) {
        await assert.rejects(cancelOrder(id, 7, { connect() { assert.fail(); } }), { status: 400 });
    }
});

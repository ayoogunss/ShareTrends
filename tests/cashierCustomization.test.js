
const { test } = require('node:test');
const assert = require('node:assert/strict');
const createOrder = require('../services/createOrder');
const cancelOrder = require('../services/cancelOrder');
test('rejects incomplete drink customizations before connecting', async () => {
    const db = {
        connect() {
            assert.fail('Invalid order should not connect to PostgreSQL');
        }
    };

    const order = {
        cashierId: 1,
        tip: '0.00',
        items: [
            {
                itemId: 5,
                quantity: 1,
                ice: 'Regular ice',
                sugar: 'Medium',
                temperature: 'Cold',
                toppings: ['Tapioca Pearls']
            },
            {
                itemId: 5,
                quantity: 1,
                ice: 'No ice',
                sugar: 'Low',
                // Missing temperature
                toppings: ['Popping Boba']
            }
        ]
    };

    await assert.rejects(
        createOrder(order, db),
        { status: 400 }
    );
});

const {
    calculateKioskPrices
} = require('../services/createKioskOrder');

test('calculates different topping prices for the same drink', async () => {
    const client = {
        async query(sql, values) {
            if (sql.includes('menu_items')) {
                return {
                    rows: [{
                        menu_item_id: 5,
                        base_price: '5.05'
                    }]
                };
            }

            throw new Error(`Unexpected query: ${sql}`);
        }
    };

    const items = [
        {
            menuItemId: 5,
            quantity: 1,
            ice: 'Regular ice',
            sugar: 'Medium',
            temperature: 'Cold',
            toppings: ['Tapioca Pearls']
        },
        {
            menuItemId: 5,
            quantity: 1,
            ice: 'No ice',
            sugar: 'Low',
            temperature: 'Cold',
            toppings: ['Popping Boba']
        }
    ];

    const result = await calculateKioskPrices(client, items);

    assert.equal(result.subtotalCents, 1135);
    assert.equal(result.pricedItems.length, 2);

    assert.deepEqual(
        result.pricedItems.map(item => item.unitPriceCents),
        [555, 580]
    );
});

const {
    prepareOrderItems
} = require('../services/createKioskOrder');

test('combines different customization prices using the base drink price', () => {
    const pricedItems = [
        {
            menuItemId: 5,
            quantity: 1,
            basePriceCents: 505,
            unitPriceCents: 555,
            lineTotalCents: 555
        },
        {
            menuItemId: 5,
            quantity: 1,
            basePriceCents: 505,
            unitPriceCents: 580,
            lineTotalCents: 580
        }
    ];

    assert.deepEqual(prepareOrderItems(pricedItems), [{
        menuItemId: 5,
        quantity: 2,
        unitPriceCents: 505
    }]);
});

const {
    calculateToppingInventory
} = require('../services/createKioskOrder');

test('calculates topping inventory for customized drinks', () => {
    const items = [
        {
            menuItemId: 5,
            quantity: 1,
            toppings: ['Tapioca Pearls']
        },
        {
            menuItemId: 5,
            quantity: 1,
            toppings: ['Popping Boba']
        }
    ];

    const inventory = calculateToppingInventory(items);

    assert.deepEqual(inventory, [
        { inventoryId: 21, amountOz: 2 },
        { inventoryId: 30, amountOz: 2 }
    ]);
});


test('customized checkout saves toppings in the cancellation snapshot', async () => {
    const queries = [];

    const client = {
        async query(sql, values = []) {
            queries.push({ sql, values });

            if (sql.includes('FROM cashiers')) {
                return { rows: [{ cashier_id: 1 }] };
            }

            if (sql.includes('FROM menu_items')) {
                return {
                    rows: [{
                        menu_item_id: 5,
                        base_price: '5.05'
                    }]
                };
            }

            if (sql.includes('INSERT INTO orders')) {
                return { rows: [{ order_id: 100 }] };
            }

            if (sql.includes('INSERT INTO kiosk_order_customizations')) {
                return { rows: [{ customization_id: 1 }] };
            }

            
            if (sql.includes('FOR UPDATE OF inventory')) {
                return {
                    rows: [
                        { inventory_id: 1, amount: '4' },
                        { inventory_id: 2, amount: '6' }
                    ]
                };
            }


            if (sql.includes('UPDATE inventory')) {
                return { rowCount: 1 };
            }

            return { rows: [], rowCount: 1 };
        },
        release() {}
    };

    const db = { connect: async () => client };

    const result = await createOrder({
        cashierId: 1,
        tip: '0.00',
        items: [
            {
                itemId: 5,
                quantity: 1,
                ice: 'Regular ice',
                sugar: 'Medium',
                temperature: 'Cold',
                toppings: ['Tapioca Pearls']
            },
            {
                itemId: 5,
                quantity: 1,
                ice: 'No ice',
                sugar: 'Low',
                temperature: 'Cold',
                toppings: ['Popping Boba']
            }
        ]
    }, db, { accountId: 7 });

    assert.equal(result.subtotal, '11.35');
    assert.equal(result.total, '12.26');

    const customizations = queries.filter(
        query => query.sql.includes('INSERT INTO kiosk_order_customizations')
    );

    assert.equal(customizations.length, 2);

    const snapshot = queries.find(
        query => query.sql.includes('INSERT INTO cashier_order_tracking')
    );

    assert.ok(snapshot, 'Cancellation snapshot should be saved');

    const deductions = JSON.parse(snapshot.values[2]);

    assert.ok(
        deductions.some(item =>
            item.inventory_id === 21 && Number(item.amount) === 2
        )
    );

    assert.ok(
        deductions.some(item =>
            item.inventory_id === 30 && Number(item.amount) === 2
        )
    );

    assert.equal(queries.at(-1).sql, 'COMMIT');
});


test('cancelling a customized order restores ingredients and toppings', async () => {
    const queries = [];

    const deductions = [
        { inventory_id: 1, amount: '4' },
        { inventory_id: 2, amount: '6' },
        { inventory_id: 21, amount: '2' },
        { inventory_id: 30, amount: '2' }
    ];

    const client = {
        async query(sql, values = []) {
            queries.push({ sql, values });

            if (sql.includes('FROM cashier_order_tracking') &&
                sql.includes('FOR UPDATE')) {
                return {
                    rows: [{
                        order_id: 100,
                        account_id: 7,
                        cancelled_at: null,
                        inventory_deductions: deductions
                    }]
                };
            }

            if (sql.includes('AS eligible')) {
                return { rows: [{ eligible: true }] };
            }

            if (sql.includes('UPDATE inventory')) {
                return { rowCount: 1 };
            }

            return { rows: [], rowCount: 1 };
        },
        release() {}
    };

    const db = { connect: async () => client };

    const result = await cancelOrder(100, 7, db);

    assert.deepEqual(result, {
        orderId: 100,
        status: 'cancelled'
    });

    const restoredInventory = queries
        .filter(query => query.sql.includes('UPDATE inventory'))
        .map(query => ({
            amount: query.values[0],
            inventoryId: query.values[1]
        }));

    assert.deepEqual(restoredInventory, [
        { amount: '4', inventoryId: 1 },
        { amount: '6', inventoryId: 2 },
        { amount: '2', inventoryId: 21 },
        { amount: '2', inventoryId: 30 }
    ]);

    assert.equal(queries.at(-1).sql, 'COMMIT');
});

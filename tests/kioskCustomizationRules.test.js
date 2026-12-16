const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateKioskPrices } = require('../services/createKioskOrder');

const item = changes => ({
    menuItemId: 1,
    quantity: 1,
    ice: 'Regular ice',
    sugar: 'Medium',
    temperature: 'Cold',
    toppings: [],
    ...changes
});

const database = category => ({
    query: async () => ({
        rows: [{ menu_item_id: 1, base_price: '4.00', category }]
    })
});

test('checkout rejects customizations that the kiosk disables', async () => {
    await assert.rejects(
        calculateKioskPrices(database('Food'), [item({ sugar: 'High' })]),
        /Food items cannot be customized/
    );
    await assert.rejects(
        calculateKioskPrices(database('Ice-Blended'), [item({ ice: 'No ice' })]),
        /do not allow ice or temperature preferences/
    );
    await assert.rejects(
        calculateKioskPrices(database('Tea'), [item({ temperature: 'Hot', ice: 'Less ice' })]),
        /Hot items do not allow an ice preference/
    );
});

test('checkout accepts neutral defaults for food and disabled ice-blended fields', async () => {
    await calculateKioskPrices(database('Food'), [item({})]);
    await calculateKioskPrices(database('Ice Blended'), [item({ sugar: 'High' })]);
    await calculateKioskPrices(database('Tea'), [item({ temperature: 'Hot' })]);
});

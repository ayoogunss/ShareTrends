const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Small DOM fixture exercises the browser script without a database or browser dependency.
class Element {
    constructor() {
        this.children = []; this.listeners = {}; this.dataset = {};
        this.value = ''; this.validity = { badInput: false }; this.disabled = true;
    }
    setAttribute() {}
    addEventListener(event, callback) { this.listeners[event] = callback; }
    replaceChildren() { this.children = []; }
    append(...children) { this.children.push(...children); }
    querySelector() { return this.children[0]?.children[2] || null; }
    focus() {}
}

test('checkout prevents repeat clicks, preserves failed carts, and clears successful carts', async () => {
    const elements = Object.fromEntries(['order-items', 'tip', 'tip-error', 'status', 'subtotal', 'tax', 'total', 'cashier', 'charge'].map(id => [id, new Element()]));
    const add = new Element();
    add.dataset = { id: '2', name: 'Milk Tea', price: '4.35' };
    let resolveRequest;
    const requests = [];
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/cashier.js'), 'utf8'), {
        document: { getElementById: id => elements[id], createElement: () => new Element(), querySelectorAll: () => [add] },
        fetch: (url, options) => {
            requests.push({ url, body: JSON.parse(options.body) });
            return new Promise(resolve => { resolveRequest = resolve; });
        }
    });
    assert.equal(elements.charge.disabled, true);
    add.listeners.click(); add.listeners.click();
    assert.equal(elements.charge.disabled, true);
    elements.cashier.value = '1'; elements.cashier.listeners.change();
    elements.tip.value = '-1'; elements.tip.listeners.input();
    assert.equal(elements.charge.disabled, true);
    elements.tip.value = '1.25'; elements.tip.listeners.input();
    assert.equal(elements.total.textContent, '$10.65');
    const failed = elements.charge.listeners.click();
    await elements.charge.listeners.click();
    add.listeners.click();
    assert.equal(requests.length, 1);
    assert.equal(add.disabled, true);
    assert.deepEqual(requests[0].body, { cashierId: 1, tip: '1.25', items: [{ itemId: 2, quantity: 2 }] });
    resolveRequest({ ok: false, json: async () => ({ error: 'Insufficient inventory.' }) });
    await failed;
    assert.equal(elements.total.textContent, '$10.65');
    assert.equal(elements.charge.disabled, false);
    assert.match(elements.status.textContent, /cart has been kept/);
    const success = elements.charge.listeners.click();
    resolveRequest({ ok: true, json: async () => ({ orderId: 42, total: '10.65' }) });
    await success;
    assert.equal(elements.total.textContent, '$0.00');
    assert.equal(elements.tip.value, '0.00');
    assert.equal(elements.charge.disabled, true);
    assert.match(elements.status.textContent, /Order #42 saved/);
});

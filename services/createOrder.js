
const pool = require("../database/db");
const getMenuItemById = require("../database/getMenuItemById");
const insertOrder = require("../database/insertOrder");
const insertOrderItem = require("../database/insertOrderItem");
const deductInventory = require("../database/deductInventory");
const insertKioskCustomization = require("../database/insertKioskCustomization");

const {
    validateKioskItems,
    calculateKioskPrices,
    calculateToppingInventory,
    deductToppingInventory,
} = require("./createKioskOrder");

const invalid = (message) =>
    Object.assign(new Error(message), { status: 400 });

const money = (cents) => (cents / 100).toFixed(2);

function toCents(value) {
    if (!["string", "number"].includes(typeof value)) {
        throw invalid("Invalid money amount.");
    }

    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));

    if (!match) {
        throw invalid("Amounts must have at most two decimal places.");
    }

    const cents =
        Number(match[1]) * 100 +
        Number((match[2] || "").padEnd(2, "0"));

    if (!Number.isSafeInteger(cents) || cents > 9999999999) {
        throw invalid("Amount is too large.");
    }

    return cents;
}

/**
 * Shared order service for Cashier and Customer Kiosk.
 *
 * Cashier:
 *   createOrder({ cashierId, items: [{ itemId, quantity }], tip })
 *
 * Kiosk:
 *   createOrder({ cashierId, items: [{ menuItemId, quantity }] })
 *
 * Supports an injected database pool for Cashier tests.
 * Supports dryRun for Kiosk testing.
 */
async function createOrder(input, databaseOrOptions = pool, { accountId } = {}) {
    const { cashierId, items, tip = "0" } = input || {};

    const database =
        databaseOrOptions &&
        typeof databaseOrOptions.connect === "function"
            ? databaseOrOptions
            : pool;

    const dryRun =
        databaseOrOptions &&
        typeof databaseOrOptions.connect !== "function" &&
        databaseOrOptions.dryRun === true;

    if (
        !Number.isSafeInteger(cashierId) ||
        cashierId < 1 ||
        cashierId > 2147483647
    ) {
        throw invalid("Select a valid cashier.");
    }

    if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
        throw invalid("Select between 1 and 100 menu items.");
    }

    const tipCents = toCents(tip);

    if (tipCents > 99999999) {
        throw invalid("Tip must not exceed $999,999.99.");
    }
    // Detect customized Cashier orders.
    const hasCustomizations = items.some(
        (item) =>
            item &&
            typeof item === "object" &&
            ["ice", "sugar", "temperature", "toppings"].some(
                (key) => Object.prototype.hasOwnProperty.call(item, key)
            )
    );

    let validatedCustomItems = null;

    if (hasCustomizations) {
        if (!items.every(
            (item) =>
                item &&
                Number.isSafeInteger(item.itemId) &&
                typeof item.ice === "string" &&
                typeof item.sugar === "string" &&
                typeof item.temperature === "string" &&
                Array.isArray(item.toppings)
        )) {
            throw invalid("Every customized drink must include valid customization fields.");
        }


        try {
            validatedCustomItems = validateKioskItems(
                items.map((item) => ({
                    menuItemId: item.itemId,
                    quantity: item.quantity,
                    ice: item.ice,
                    sugar: item.sugar,
                    temperature: item.temperature,
                    toppings: item.toppings
                }))
            );
        } catch (error) {
            throw invalid(error.message);
        }
    }

    // Cashier uses itemId; Kiosk uses menuItemId.
    // Preserve Cashier's duplicate-item validation.
    const quantities = new Map();
    const cashierIds = new Set();

    for (const item of items) {
        if (!item || typeof item !== "object") {
            throw invalid("Invalid menu item.");
        }

        const isCashierItem = item.itemId !== undefined;

        const itemId = isCashierItem
            ? item.itemId
            : item.menuItemId;

        const quantity = item.quantity;

        if (
            !Number.isSafeInteger(itemId) ||
            itemId < 1 ||
            itemId > 2147483647 ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 999
        ) {
            throw invalid("Invalid menu item or quantity.");
        }

        if (isCashierItem) {
            // Preserve duplicate restrictions for regular Cashier orders.
            // Customized orders may contain different versions of a drink.
            if (
                !hasCustomizations &&
                (cashierIds.has(itemId) || quantities.has(itemId))
            ) {
                throw invalid("Each cashier item must have a unique ID.");
            }

            cashierIds.add(itemId);
        } else if (cashierIds.has(itemId)) {
            throw invalid("Duplicate menu item ID.");
        }


        const combined = (quantities.get(itemId) || 0) + quantity;

        if (!Number.isSafeInteger(combined) || combined > 999) {
            throw invalid("Item quantity exceeds the allowed limit.");
        }

        quantities.set(itemId, combined);
    }

    const client = await database.connect();
    let began = false;
    let discardConnection = false;

    try {
        await client.query("BEGIN");
        began = true;

        const cashier = await client.query(
            `SELECT cashier_id
             FROM cashiers
             WHERE cashier_id = $1
             FOR SHARE`,
            [cashierId]
        );

        if (!cashier.rows.length) {
            throw invalid("Selected cashier is no longer available.");
        }

        let pricedItems = [];
        let subtotalCents = 0;

        // Sort item IDs consistently before reading prices.
        const sortedItems = [...quantities.entries()].sort(
            (a, b) => a[0] - b[0]
        );

        for (const [itemId, quantity] of sortedItems) {
            const menuItem = await getMenuItemById(client, itemId);

            if (!menuItem) {
                throw invalid("A selected menu item is no longer available.");
            }

            const priceCents = toCents(menuItem.base_price);
            const lineTotal = priceCents * quantity;

            if (
                !Number.isSafeInteger(lineTotal) ||
                !Number.isSafeInteger(subtotalCents + lineTotal)
            ) {
                throw invalid("Order total is too large.");
            }

            subtotalCents += lineTotal;

            pricedItems.push({
                itemId,
                menuItemId: itemId,
                quantity,
                priceCents
            });
        }

        // Recalculate customized orders using the Kiosk's
        // existing server-side topping prices.
        let customizedPricedItems = [];

        if (hasCustomizations) {
            const pricing = await calculateKioskPrices(
                client,
                validatedCustomItems
            );

            customizedPricedItems = pricing.pricedItems;
            subtotalCents = pricing.subtotalCents;

            // Keep one order_items row per menu item.
            // Store base prices here; customization records
            // preserve each topping-inclusive unit price.
            pricedItems = [];

            for (const [itemId, quantity] of sortedItems) {
                const menuItem = await getMenuItemById(client, itemId);

                if (!menuItem) {
                    throw invalid("A selected menu item is no longer available.");
                }

                pricedItems.push({
                    itemId,
                    menuItemId: itemId,
                    quantity,
                    priceCents: toCents(menuItem.base_price)
                });
            }

        }

        // Preserve the Cashier's 8% tax calculation.
        const taxCents = Math.round(subtotalCents * 8 / 100);
        const totalCents = subtotalCents + taxCents + tipCents;

        if (
            !Number.isSafeInteger(totalCents) ||
            totalCents > 9999999999
        ) {
            throw invalid("Order total is too large.");
        }

        const orderId = await insertOrder(
            client,
            cashierId,
            money(tipCents),
            money(totalCents)
        );

        for (const item of pricedItems) {
            await insertOrderItem(
                client,
                orderId,
                item.itemId,
                item.quantity,
                money(item.priceCents)
            );
        }
        // Save the individual customization selections.
        if (hasCustomizations) {
            for (const item of customizedPricedItems) {
                await insertKioskCustomization(
                    client,
                    orderId,
                    item
                );
            }
        }
        // Deduct regular drink ingredients.
        const deductions = await deductInventory(client, orderId);

        // Deduct toppings and include them in the cancellation snapshot.
        if (hasCustomizations) {
            const toppingInventory =
                calculateToppingInventory(customizedPricedItems);

            await deductToppingInventory(client, toppingInventory);

            for (const topping of toppingInventory) {
                const existing = deductions.find(
                    entry => Number(entry.inventory_id) === topping.inventoryId
                );

                if (existing) {
                    existing.amount = (
                        Number(existing.amount) + topping.amountOz
                    ).toString();
                } else {
                    deductions.push({
                        inventory_id: topping.inventoryId,
                        amount: topping.amountOz.toString()
                    });
                }
            }
        }

        if (accountId !== undefined) {
            await client.query(
                `INSERT INTO cashier_order_tracking (order_id, account_id, inventory_deductions)
                 VALUES ($1, $2, $3::jsonb)`,
                [orderId, accountId, JSON.stringify(deductions)]
            );
        }

        if (dryRun) {
            await client.query("ROLLBACK");
            began = false;
        } else {
            await client.query("COMMIT");
            began = false;
        }

        const cashierResponse = {
            orderId,
            subtotal: money(subtotalCents),
            tax: money(taxCents),
            tip: money(tipCents),
            total: money(totalCents)
        };

        // Cashier expects exactly these five properties.
        if (items.every((item) => item.itemId !== undefined)) {
            return cashierResponse;
        }

        // Kiosk additionally expects totalAmount and item details.
        return {
            ...cashierResponse,
            totalAmount: money(totalCents),
            items: pricedItems.map((item) => ({
                menuItemId: item.menuItemId,
                quantity: item.quantity,
                unitPrice: money(item.priceCents)
            }))
        };

    } catch (error) {
        if (began) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                discardConnection = true;
                console.error("Order rollback failed:", rollbackError);
            }
        }

        throw error;
    } finally {
        client.release(discardConnection);
    }
}

module.exports = createOrder;

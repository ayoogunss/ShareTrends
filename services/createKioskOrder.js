
const pool = require('../database/db');
const getMenuItemById = require('../database/getMenuItemById');
const insertOrder = require('../database/insertOrder');
const insertOrderItem = require('../database/insertOrderItem');


const deductInventory = require('../database/deductInventory');
const insertKioskCustomization = require('../database/insertKioskCustomization');


const TOPPINGS = {
    'Tapioca Pearls': {
        inventoryId: 21,
        priceCents: 50,
        quantityOz: 2
    },
    'Popping Boba': {
        inventoryId: 30,
        priceCents: 75,
        quantityOz: 2
    },
    'Coffee Jelly': {
        inventoryId: 29,
        priceCents: 50,
        quantityOz: 2
    },
    'Pudding': {
        inventoryId: 25,
        priceCents: 200,
        quantityOz: 2
    },
    'Cheese Foam': {
        inventoryId: 60,
        priceCents: 200,
        quantityOz: 2
    }
};



function validateKioskItems(items) {
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
        throw new Error('Your cart must contain between 1 and 100 items.');
    }

    return items.map((item) => {
        const menuItemId = item?.menuItemId;
        const quantity = item?.quantity;
        const toppings = item?.toppings ?? [];


const ice = item?.ice ?? 'Regular ice';
const sugar = item?.sugar ?? 'Medium';
const temperature = item?.temperature ?? 'Cold';
const size = item?.size ?? 'Medium';

if (
    !['Regular ice', 'No ice', 'Less ice', 'More ice'].includes(ice) ||
    !['High', 'Medium', 'Low', 'No sugar'].includes(sugar) ||
    !['Hot', 'Cold'].includes(temperature) ||
    !['Small', 'Medium', 'Large'].includes(size)
) {
    throw new Error('Invalid drink customization.');
}


        if (
            !Number.isSafeInteger(menuItemId) ||
            menuItemId <= 0 ||
            menuItemId > 2147483647 ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 999
        ) {
            throw new Error('Invalid drink ID or quantity.');
        }

        if (
            !Array.isArray(toppings) ||
            toppings.length > Object.keys(TOPPINGS).length ||
            toppings.some(
                (name) =>
                    typeof name !== 'string' ||
                    !Object.prototype.hasOwnProperty.call(TOPPINGS, name)
            ) ||
            new Set(toppings).size !== toppings.length
        ) {
            throw new Error('Invalid topping selection.');
        }

        
return {
    menuItemId,
    quantity,
    ice,
    sugar,
    temperature,
    toppings: [...toppings].sort()
};

    });
}


async function calculateKioskPrices(client, items) {
    const pricedItems = [];
    let subtotalCents = 0;

    for (const item of items) {
        const menuItem = await getMenuItemById(
            client,
            item.menuItemId
        );

        if (!menuItem) {
            throw new Error(
                `Menu item ${item.menuItemId} was not found.`
            );
        }

        const category = String(menuItem.category || '')
            .trim()
            .toLowerCase()
            .replace(/[\s_]+/g, '-');
        const hasDefaultCustomization =
            item.ice === 'Regular ice' &&
            item.sugar === 'Medium' &&
            item.temperature === 'Cold' &&
            item.toppings.length === 0;

        if (category === 'food' && !hasDefaultCustomization) {
            throw Object.assign(
                new Error('Food items cannot be customized.'),
                { status: 400 }
            );
        }
        if (
            category === 'ice-blended' &&
            (item.ice !== 'Regular ice' || item.temperature !== 'Cold')
        ) {
            throw Object.assign(
                new Error('Ice-blended items do not allow ice or temperature preferences.'),
                { status: 400 }
            );
        }
        if (item.temperature === 'Hot' && item.ice !== 'Regular ice') {
            throw Object.assign(
                new Error('Hot items do not allow an ice preference.'),
                { status: 400 }
            );
        }

        const basePriceCents = Math.round(
            Number(menuItem.base_price) * 100
        );

        if (
            !Number.isSafeInteger(basePriceCents) ||
            basePriceCents < 0
        ) {
            throw new Error('Invalid menu item price.');
        }

        const toppingPriceCents = item.toppings.reduce(
            (total, toppingName) =>
                total + TOPPINGS[toppingName].priceCents,
            0
        );

        const unitPriceCents =
            basePriceCents + toppingPriceCents;

        const lineTotalCents =
            unitPriceCents * item.quantity;

        if (
            !Number.isSafeInteger(lineTotalCents) ||
            !Number.isSafeInteger(
                subtotalCents + lineTotalCents
            )
        ) {
            throw new Error('Order total is too large.');
        }

        subtotalCents += lineTotalCents;

        pricedItems.push({
            ...item,
            basePriceCents,
            toppingPriceCents,
            unitPriceCents,
            lineTotalCents
        });
    }

    return {
        pricedItems,
        subtotalCents
    };
}


function calculateToppingInventory(items) {
    const requiredInventory = new Map();

    for (const item of items) {
        for (const toppingName of item.toppings) {
            const topping = TOPPINGS[toppingName];

            if (!topping) {
                throw new Error(`Unsupported topping: ${toppingName}`);
            }

            const amount = topping.quantityOz * item.quantity;

            const currentAmount =
                requiredInventory.get(topping.inventoryId) || 0;

            requiredInventory.set(
                topping.inventoryId,
                currentAmount + amount
            );
        }
    }

    return [...requiredInventory.entries()]
        .map(([inventoryId, amountOz]) => ({
            inventoryId,
            amountOz
        }))
        .sort((a, b) => a.inventoryId - b.inventoryId);
}


async function deductToppingInventory(client, requiredInventory) {
    for (const { inventoryId, amountOz } of requiredInventory) {
        if (
            !Number.isSafeInteger(inventoryId) ||
            !Number.isSafeInteger(amountOz) ||
            amountOz <= 0
        ) {
            throw new Error('Invalid topping inventory requirement.');
        }

        const result = await client.query(
            `UPDATE inventory
             SET amount_remaining = amount_remaining - $1
             WHERE inventory_id = $2
               AND unit = 'oz'
               AND amount_remaining >= $1
             RETURNING inventory_id`,
            [amountOz, inventoryId]
        );

        if (result.rowCount !== 1) {
            throw Object.assign(
                new Error('Insufficient topping inventory.'),
                { status: 409 }
            );
        }
    }
}



function combineOrderItems(pricedItems) {
    const combined = new Map();

    for (const item of pricedItems) {
        const existing = combined.get(item.menuItemId);

        if (existing) {
            existing.quantity += item.quantity;
        } else {
            combined.set(item.menuItemId, {
                menuItemId: item.menuItemId,
                quantity: item.quantity,
                unitPriceCents: item.basePriceCents
            });
        }
    }

    return [...combined.values()];
}


function prepareOrderItems(pricedItems) {
    const combinedItems = combineOrderItems(pricedItems);

    return combinedItems.map((item) => {
        if (item.quantity > 999) {
            throw new Error('Item quantity exceeds the allowed limit.');
        }

        return item;
    });
}


async function createKioskOrder(
    {
        cashierId,
        customerId = null,
        customerName,
        pointsToRedeem = 0,
        items
    },
    { dryRun = false } = {}
) {
    if (!Number.isSafeInteger(cashierId) || cashierId <= 0) {
        throw new Error('Invalid Kiosk cashier ID.');
    }
    if (
        customerId !== null &&
        (
            !Number.isSafeInteger(customerId) ||
            customerId <= 0 ||
            customerId > 2147483647
        )
    ) {
        throw new Error('Invalid rewards customer ID.');
    } if (
        !Number.isSafeInteger(pointsToRedeem) ||
        pointsToRedeem < 0 ||
        pointsToRedeem > 2147483647 ||
        pointsToRedeem % 2500 !== 0
    ) {
        throw Object.assign(
            new Error(
                'Rewards points must be redeemed in complete 2,500-point increments.'
            ),
            { status: 400 }
        );
    }

    if (pointsToRedeem > 0 && customerId === null) {
        throw Object.assign(
            new Error(
                'Please sign in to redeem rewards points.'
            ),
            { status: 401 }
        );
    }

if (
    typeof customerName !== 'string' ||
    !customerName.trim() ||
    customerName.trim().length > 80
) {
    throw new Error('Invalid customer name.');
}

const validatedCustomerName = customerName.trim();


const validatedItems = validateKioskItems(items);
const client = await pool.connect();
let transactionActive = false;
let discardConnection = false;

try {
    await client.query('BEGIN');
    transactionActive = true;


        const cashierResult = await client.query(
            `SELECT cashier_id
             FROM cashiers
             WHERE cashier_id = $1
             FOR SHARE`,
            [cashierId]
        );

        if (cashierResult.rowCount !== 1) {
            throw new Error('Kiosk cashier not found.');
        }

        let rewardsCustomer = null;

        if (customerId !== null) {
            const customerResult = await client.query(
                `SELECT customer_id, points_balance
                FROM customers
                WHERE customer_id = $1
                AND is_active = TRUE
                FOR UPDATE`,
                [customerId]
            );

            if (customerResult.rowCount !== 1) {
                throw Object.assign(
                    new Error(
                        'Your rewards session is no longer valid. Please sign in again.'
                    ),
                    { status: 401 }
                );
            }

            rewardsCustomer = customerResult.rows[0];
        }

        const { pricedItems, subtotalCents } =
            await calculateKioskPrices(client, validatedItems);

        const orderItems = prepareOrderItems(pricedItems);
        const toppingInventory = calculateToppingInventory(pricedItems);

        let rewardsDiscountCents = 0;

        if (pointsToRedeem > 0) {
            const availablePoints =
                Number(rewardsCustomer.points_balance);

            if (
                !Number.isSafeInteger(availablePoints) ||
                availablePoints < 0
            ) {
                throw new Error(
                    'The rewards balance is invalid.'
                );
            }

            if (pointsToRedeem > availablePoints) {
                throw Object.assign(
                    new Error(
                        'You do not have enough rewards points for this redemption.'
                    ),
                    { status: 409 }
                );
            }

            rewardsDiscountCents =
                (pointsToRedeem / 2500) * 500;

            if (rewardsDiscountCents > subtotalCents) {
                throw Object.assign(
                    new Error(
                        'The rewards discount cannot exceed the eligible purchase subtotal.'
                    ),
                    { status: 400 }
                );
            }
        }

        const eligibleSubtotalCents =
            subtotalCents - rewardsDiscountCents;

        // Preserve the existing 8% tax policy while applying tax
        // to the subtotal remaining after the rewards discount.
        const taxCents = Math.round(
            eligibleSubtotalCents * 8 / 100
        );

        const totalCents =
            eligibleSubtotalCents + taxCents;

        if (
            !Number.isSafeInteger(totalCents) ||
            totalCents > 9999999999
        ) {
            throw new Error('Order total is too large.');
        }

        const money = (cents) => (cents / 100).toFixed(2);

        // Create the order using the final topping-inclusive price.
        const orderId = await insertOrder(
            client,
            cashierId,
            money(totalCents)
        );


await client.query(
    `UPDATE orders
     SET customer_name = $1,
         customer_id = $2,
         points_redeemed = $3,
         rewards_discount_amount = $4
     WHERE order_id = $5`,
    [
        validatedCustomerName,
        customerId,
        pointsToRedeem,
        money(rewardsDiscountCents),
        orderId
    ]
);

        // Save combined order items for existing sales reports.
        for (const item of orderItems) {
            await insertOrderItem(
                client,
                orderId,
                item.menuItemId,
                item.quantity,
                money(item.unitPriceCents)
            );
        }

        // Save each customized version separately.
        for (const item of pricedItems) {
            await insertKioskCustomization(
                client,
                orderId,
                item
            );
        }

        // Lock all standard and extra ingredient rows
        // in a consistent order before changing inventory.
        const toppingIds = toppingInventory.map(
            (item) => item.inventoryId
        );

        await client.query(
            `SELECT inventory_id
             FROM inventory
             WHERE inventory_id IN (
                 SELECT inventory_id
                 FROM menu_item_ingredients
                 WHERE menu_item_id = ANY($1::integer[])

                 UNION

                 SELECT unnest($2::integer[])
             )
             ORDER BY inventory_id
             FOR UPDATE`,
            [
                orderItems.map((item) => item.menuItemId),
                toppingIds
            ]
        );

        // Deduct ingredients already included in drink recipes.
        await deductInventory(client, orderId);

        // Deduct the extra 2 oz per selected topping.
        await deductToppingInventory(client, toppingInventory);

        let pointsEarned = 0;
        let updatedPointsBalance = null;

        if (rewardsCustomer) {
            const startingPointsBalance =
                Number(rewardsCustomer.points_balance);

            if (
                !Number.isSafeInteger(startingPointsBalance) ||
                startingPointsBalance < 0
            ) {
                throw new Error(
                    'The rewards balance is invalid.'
                );
            }

            /*
            * Earn one point per eligible cent after the discount.
            * Tax is not included.
            */
            pointsEarned = eligibleSubtotalCents;

            const balanceAfterRedemption =
                startingPointsBalance - pointsToRedeem;

            if (
                pointsEarned > 2147483647 ||
                balanceAfterRedemption < 0 ||
                balanceAfterRedemption + pointsEarned > 2147483647
            ) {
                throw new Error(
                    'The resulting rewards balance is too large.'
                );
            }

            updatedPointsBalance = startingPointsBalance;

            /*
            * Redemption happens first, so points earned by this order
            * cannot be used to pay for the same order.
            */
            if (pointsToRedeem > 0) {
                const redemptionResult = await client.query(
                    `UPDATE customers
                    SET points_balance = points_balance - $2
                    WHERE customer_id = $1
                    AND points_balance >= $2
                    RETURNING points_balance`,
                    [customerId, pointsToRedeem]
                );

                if (redemptionResult.rowCount !== 1) {
                    throw Object.assign(
                        new Error(
                            'You do not have enough rewards points for this redemption.'
                        ),
                        { status: 409 }
                    );
                }

                updatedPointsBalance =
                    Number(redemptionResult.rows[0].points_balance);

                await client.query(
                    `INSERT INTO rewards_transactions (
                        customer_id,
                        order_id,
                        points_change,
                        transaction_type
                    )
                    VALUES ($1, $2, $3, 'REDEEM')`,
                    [
                        customerId,
                        orderId,
                        -pointsToRedeem
                    ]
                );
            }

            if (pointsEarned > 0) {
                const earningResult = await client.query(
                    `UPDATE customers
                    SET points_balance = points_balance + $2
                    WHERE customer_id = $1
                    RETURNING points_balance`,
                    [customerId, pointsEarned]
                );

                updatedPointsBalance =
                    Number(earningResult.rows[0].points_balance);

                await client.query(
                    `INSERT INTO rewards_transactions (
                        customer_id,
                        order_id,
                        points_change,
                        transaction_type
                    )
                    VALUES ($1, $2, $3, 'EARN')`,
                    [
                        customerId,
                        orderId,
                        pointsEarned
                    ]
                );
            }
        }

if (dryRun) {
    await client.query('ROLLBACK');
} else {
    await client.query('COMMIT');
}

transactionActive = false;



        return {
            orderId,
            originalEligibleSubtotal: money(subtotalCents),
            subtotal: money(eligibleSubtotalCents),
            rewardsDiscount: money(rewardsDiscountCents),
            tax: money(taxCents),
            tip: '0.00',
            total: money(totalCents),
            totalAmount: money(totalCents),
            pointsRedeemed: pointsToRedeem,
            pointsEarned,
            updatedPointsBalance
        };

    
} catch (error) {
    if (transactionActive) {
        try {
            await client.query('ROLLBACK');
            transactionActive = false;
        } catch (rollbackError) {
            discardConnection = true;
            console.error(
                'Kiosk transaction rollback failed:',
                rollbackError
            );
        }
    }

    throw error;
} finally {
    client.release(discardConnection);
}

}


module.exports = {
    TOPPINGS,
    validateKioskItems,
    calculateKioskPrices,
    calculateToppingInventory,
    deductToppingInventory,
    combineOrderItems,
    prepareOrderItems,
    createKioskOrder
};

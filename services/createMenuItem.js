const pool = require('../database/db');

class MenuItemInputError extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
    }
}

function normalizeMenuItem({ name, price, category, ingredients } = {}) {
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const normalizedCategory = typeof category === 'string' ? category.trim() : '';
    const normalizedPrice = Number(price);

    if (!normalizedName || normalizedName.length > 120) {
        throw new MenuItemInputError('Enter a drink name of 120 characters or fewer.');
    }
    if (!normalizedCategory || normalizedCategory.length > 80) {
        throw new MenuItemInputError('Enter a category of 80 characters or fewer.');
    }
    if (price === '' || !Number.isFinite(normalizedPrice) || normalizedPrice < 0 || normalizedPrice > 10000) {
        throw new MenuItemInputError('Enter a valid drink price.');
    }
    if (!Array.isArray(ingredients) || ingredients.length === 0 || ingredients.length > 100) {
        throw new MenuItemInputError('Add at least one ingredient.');
    }

    const seenInventoryIds = new Set();
    const normalizedIngredients = ingredients.map((ingredient) => {
        const inventoryId = Number(ingredient?.inventoryId);
        const quantity = Number(ingredient?.quantity);

        if (!Number.isSafeInteger(inventoryId) || inventoryId <= 0) {
            throw new MenuItemInputError('Choose an inventory item for every ingredient.');
        }
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) {
            throw new MenuItemInputError('Enter a positive amount for every ingredient.');
        }
        if (seenInventoryIds.has(inventoryId)) {
            throw new MenuItemInputError('Each ingredient can only be added once.');
        }

        seenInventoryIds.add(inventoryId);
        return { inventoryId, quantity };
    });

    return {
        name: normalizedName,
        price: normalizedPrice,
        category: normalizedCategory,
        ingredients: normalizedIngredients
    };
}

async function createMenuItem(input, database = pool) {
    const menuItem = normalizeMenuItem(input);
    const client = await database.connect();

    try {
        await client.query('BEGIN');

        const inventoryIds = menuItem.ingredients.map(({ inventoryId }) => inventoryId);
        const existingInventory = await client.query(
            `SELECT inventory_id
             FROM inventory
             WHERE inventory_id = ANY($1::integer[])
             FOR SHARE`,
            [inventoryIds]
        );

        if (existingInventory.rows.length !== inventoryIds.length) {
            throw new MenuItemInputError('One or more selected ingredients no longer exist.');
        }

        const insertedMenuItem = await client.query(
            `INSERT INTO menu_items (item_name, base_price, category)
             VALUES ($1, $2, $3)
             RETURNING menu_item_id`,
            [menuItem.name, menuItem.price, menuItem.category]
        );
        const menuItemId = insertedMenuItem.rows[0].menu_item_id;

        for (const ingredient of menuItem.ingredients) {
            await client.query(
                `INSERT INTO menu_item_ingredients
                    (menu_item_id, inventory_id, quantity_used)
                 VALUES ($1, $2, $3)`,
                [menuItemId, ingredient.inventoryId, ingredient.quantity]
            );
        }

        await client.query('COMMIT');
        return menuItemId;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { createMenuItem, normalizeMenuItem, MenuItemInputError };

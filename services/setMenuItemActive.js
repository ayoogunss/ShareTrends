const pool = require('../database/db');

class MenuItemAvailabilityError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'MenuItemAvailabilityError';
        this.status = status;
    }
}

async function setMenuItemActive(id, isActive, database = pool) {
    const menuItemId = Number(id);
    if (!Number.isSafeInteger(menuItemId) || menuItemId <= 0) {
        throw new MenuItemAvailabilityError('Select a valid drink.', 400);
    }
    if (typeof isActive !== 'boolean') {
        throw new TypeError('Menu item availability must be a boolean.');
    }

    const updated = await database.query(
        `UPDATE menu_items
         SET is_active = $2
         WHERE menu_item_id = $1
         RETURNING menu_item_id`,
        [menuItemId, isActive]
    );

    if (updated.rowCount !== 1) {
        throw new MenuItemAvailabilityError('Drink not found.', 404);
    }
}

module.exports = { setMenuItemActive, MenuItemAvailabilityError };

const inventoryDb = require('../database/getAllInventory');
const db = require('../database/db');
const getManagerMenuItems = require('../database/getManagerMenuItems');
const { getOrderTrends } = require('../database/getOrderTrends');
const { createMenuItem } = require('../services/createMenuItem');
const { setMenuItemActive } = require('../services/setMenuItemActive');

let salesReportDb = {};
try {
    salesReportDb = require('../database/getSalesReport');
} catch (e) {
    salesReportDb.getSalesByItem = async () => [];
}

exports.getDashboard = async (req, res) => {
    try {
        let inventory = [];
        try {
            inventory = await inventoryDb.getAllInventory();
        } catch (invErr) {
            console.error('Error fetching inventory:', invErr);
            inventory = [];
        }

        let employees = [];
        try {
            const empRes = await db.query('SELECT cashier_id AS id, cashier_name AS name, cashier_pay AS pay, \'Cashier\' AS role FROM cashiers ORDER BY cashier_id;');
            employees = empRes.rows.map(e => ({
                id: e.id,
                name: e.name,
                pay: parseFloat(e.pay || 0),
                role: e.role
            }));
        } catch (empErr) {
            employees = [{ id: 1, name: 'Alex Rivera', pay: 15.0, role: 'Cashier' }];
        }

        let menuItems = [];
        try {
            menuItems = await getManagerMenuItems();
        } catch (menuErr) {
            menuItems = [{ id: 1, name: 'Classic Pearl Milk Tea', category: 'MILK SERIES', price: 50.0, isActive: true }];
        }

        const selectedReport = req.query.reportType || 'Order Trends';
        const startDate = req.query.startDate || '';
        const endDate = req.query.endDate || '';

let salesReportRows = [];
let orderTrendsRows = [];

if (startDate && endDate) {
    try {
        if (selectedReport === 'Sales Report') {
            salesReportRows = await salesReportDb.getSalesByItem(
                startDate,
                endDate
            );
        } else if (selectedReport === 'Order Trends') {
            orderTrendsRows = await getOrderTrends(
                startDate,
                endDate
            );
        }
    } catch (reportErr) {
        console.error('Error fetching report data:', reportErr);
    }
}


        const alerts = [];
        inventory.forEach(item => {
            const amount = Number(item.amountRemaining ?? 0);
            if (amount <= 0) {
                alerts.push({ type: 'danger', message: `OUT OF STOCK: ${item.name} (0 ${item.unit}) - Reorder immediately!` });
            } else if (amount <= 10.0) {
                alerts.push({ type: 'warning', message: `LOW STOCK: ${item.name} (${amount.toFixed(2)} ${item.unit} remaining)` });
            }
        });
        if (alerts.length === 0) {
            alerts.push({ type: 'success', message: 'All stock levels operational. No items out of stock.' });
        }

        if (req.headers['accept'] && req.headers['accept'].includes('application/json')) {
return res.json({
    inventory,
    employees,
    menuItems,
    alerts,
    selectedReport,
    startDate,
    endDate,
    salesReportRows,
    orderTrendsRows
});

        }

        res.render('manager');
    } catch (error) {
        console.error('Unable to load manager dashboard:', error);
        res.status(500).json({ error: 'Unable to load manager dashboard. Please try again.' });
    }
};

exports.addInventoryItem = async (req, res) => {
    try {
        const { name, amount, unit } = req.body;
        await inventoryDb.addInventoryItem(name, parseFloat(amount), unit);
        const inventory = await inventoryDb.getAllInventory();
        return res.json({ success: true, inventory });
    } catch (error) {
        console.error('Unable to add inventory item:', error);
        res.status(500).json({ success: false, error: 'Unable to add inventory item.' });
    }
};

exports.updateInventoryItem = async (req, res) => {
    try {
        const { id, amount } = req.body;
        await inventoryDb.updateInventoryAmount(parseInt(id, 10), parseFloat(amount));

        const inventory = await inventoryDb.getAllInventory();
        const alerts = [];
        inventory.forEach(item => {
            const stockLevel = Number(item.amountRemaining ?? 0);
            if (stockLevel <= 0) {
                alerts.push({ type: 'danger', message: `OUT OF STOCK: ${item.name} (0 ${item.unit}) - Reorder immediately!` });
            } else if (stockLevel <= 10.0) {
                alerts.push({ type: 'warning', message: `LOW STOCK: ${item.name} (${stockLevel.toFixed(2)} ${item.unit} remaining)` });
            }
        });
        if (alerts.length === 0) {
            alerts.push({ type: 'success', message: 'All stock levels operational. No items out of stock.' });
        }

        res.json({ success: true, inventory, alerts });
    } catch (error) {
        console.error('Unable to update inventory item:', error);
        res.status(500).json({ success: false, error: 'Unable to update inventory item.' });
    }
};

exports.deleteInventoryItem = async (req, res) => {
    try {
        const { id } = req.body;
        await db.query('DELETE FROM inventory WHERE inventory_id = $1;', [parseInt(id, 10)]);
        const inventory = await inventoryDb.getAllInventory();
        res.json({ success: true, inventory });
    } catch (error) {
        console.error('Unable to delete inventory item:', error);
        res.status(500).json({ success: false, error: 'Unable to delete inventory item.' });
    }
};

exports.addEmployee = async (req, res) => {
    try {
        const { name, pay } = req.body;
        await db.query(
            'INSERT INTO cashiers (manager_id, cashier_name, cashier_pay) VALUES (1, $1, $2);',
            [name, parseFloat(pay)]
        );
        const empRes = await db.query('SELECT cashier_id AS id, cashier_name AS name, cashier_pay AS pay, \'Cashier\' AS role FROM cashiers ORDER BY cashier_id;');
        const employees = empRes.rows.map(e => ({ id: e.id, name: e.name, pay: parseFloat(e.pay || 0), role: e.role }));
        return res.json({ success: true, employees });
    } catch (error) {
        console.error('Unable to add employee:', error);
        res.status(500).json({ success: false, error: 'Unable to add employee.' });
    }
};

exports.updateEmployee = async (req, res) => {
    try {
        const { id, pay } = req.body;
        await db.query(
            'UPDATE cashiers SET cashier_pay = $1 WHERE cashier_id = $2;',
            [parseFloat(pay), parseInt(id, 10)]
        );
        const empRes = await db.query('SELECT cashier_id AS id, cashier_name AS name, cashier_pay AS pay, \'Cashier\' AS role FROM cashiers ORDER BY cashier_id;');
        const employees = empRes.rows.map(e => ({ id: e.id, name: e.name, pay: parseFloat(e.pay || 0), role: e.role }));
        res.json({ success: true, employees });
    } catch (error) {
        console.error('Unable to update employee:', error);
        res.status(500).json({ success: false, error: 'Unable to update employee.' });
    }
};

exports.deleteEmployee = async (req, res) => {
    try {
        const { id } = req.body;
        await db.query('DELETE FROM cashiers WHERE cashier_id = $1;', [parseInt(id, 10)]);
        const empRes = await db.query('SELECT cashier_id AS id, cashier_name AS name, cashier_pay AS pay, \'Cashier\' AS role FROM cashiers ORDER BY cashier_id;');
        const employees = empRes.rows.map(e => ({ id: e.id, name: e.name, pay: parseFloat(e.pay || 0), role: e.role }));
        res.json({ success: true, employees });
    } catch (error) {
        console.error('Unable to delete employee:', error);
        res.status(500).json({ success: false, error: 'Unable to delete employee.' });
    }
};

exports.addMenuItem = async (req, res) => {
    try {
        await createMenuItem(req.body);
        const menuItems = await getManagerMenuItems();
        return res.status(201).json({ success: true, menuItems });
    } catch (error) {
        console.error('Unable to add menu item:', error);
        const status = error.status === 400 ? 400 : 500;
        res.status(status).json({
            success: false,
            error: status === 400 ? error.message : 'Unable to add menu item.'
        });
    }
};

exports.getNewMenuItemPage = async (req, res) => {
    const wantsJson = (req.headers.accept || '').includes('application/json');
    if (!wantsJson) {
        return res.render('manager');
    }

    try {
        const [inventory, categoryResult] = await Promise.all([
            inventoryDb.getAllInventory(),
            db.query(
                `SELECT DISTINCT category
                 FROM menu_items
                 WHERE category IS NOT NULL AND BTRIM(category) <> ''
                 ORDER BY category`
            )
        ]);
        return res.json({
            inventory,
            categories: categoryResult.rows.map(row => row.category)
        });
    } catch (error) {
        console.error('Unable to load ingredients:', error);
        return res.status(500).json({ error: 'Unable to load ingredients.' });
    }
};

exports.updateMenuItem = async (req, res) => {
    try {
        const { id, price } = req.body;
        await db.query('UPDATE menu_items SET base_price = $1 WHERE menu_item_id = $2;', [parseFloat(price), parseInt(id, 10)]);
        const menuItems = await getManagerMenuItems();
        return res.json({ success: true, menuItems });
    } catch (error) {
        console.error('Unable to update menu item:', error);
        res.status(500).json({ success: false, error: 'Unable to update menu item.' });
    }
};

async function updateMenuItemAvailability(req, res, isActive) {
    const action = isActive ? 'restore' : 'retire';
    try {
        const { id } = req.body;
        await setMenuItemActive(id, isActive);
        const menuItems = await getManagerMenuItems();
        res.json({ success: true, menuItems });
    } catch (error) {
        const status = [400, 404].includes(error.status) ? error.status : 500;
        if (status === 500) console.error(`Unable to ${action} menu item:`, error);
        res.status(status).json({
            success: false,
            error: status === 500 ? `Unable to ${action} menu item.` : error.message
        });
    }
}

exports.retireMenuItem = (req, res) => updateMenuItemAvailability(req, res, false);
exports.restoreMenuItem = (req, res) => updateMenuItemAvailability(req, res, true);

exports.addSeasonalItem = async (req, res) => { res.json({ success: true }); };
exports.addIngredientToItem = async (req, res) => { res.json({ success: true }); };

exports.getXReport = async (req, res) => {
    res.send("X-Report endpoint placeholder");
};

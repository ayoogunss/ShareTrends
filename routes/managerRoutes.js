const express = require('express');
const router = express.Router();
const managerController = require('../controllers/managerController');
const { requireManager, requireCsrf } = require('../middleware/auth');

router.use(requireManager);
router.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    return requireCsrf(req, res, next);
});

// Manager Portal Routes
router.get('/', managerController.getDashboard);
router.get('/reports', managerController.getDashboard); // Captures the report form GET submission

// Inventory routes
router.post('/inventory/add', managerController.addInventoryItem);
router.post('/inventory/update', managerController.updateInventoryItem);
router.post('/inventory/delete', managerController.deleteInventoryItem); // <-- Added to match frontend delete calls[cite: 1]

// Employee routes
router.post('/employee/add', managerController.addEmployee);
router.post('/employee/update', managerController.updateEmployee);
router.post('/employee/delete', managerController.deleteEmployee);

// Menu routes
router.get('/menu/new', managerController.getNewMenuItemPage);
router.post('/menu/add', managerController.addMenuItem);
router.post('/menu/update', managerController.updateMenuItem);
router.post('/menu/retire', managerController.retireMenuItem);
router.post('/menu/restore', managerController.restoreMenuItem);
router.post('/menu/seasonal/add', managerController.addSeasonalItem);
router.post('/menu/ingredient/add', managerController.addIngredientToItem);

// Miscellaneous reports
router.get('/x-report', managerController.getXReport);

module.exports = router;

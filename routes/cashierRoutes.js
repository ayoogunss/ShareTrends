const router = require('express').Router();
const cashierController = require('../controllers/cashierController');
const { requireCashier, requireCsrf } = require('../middleware/auth');

router.use(requireCashier);
router.get('/', cashierController.show);
router.get('/menu', cashierController.menu);
router.post('/orders', requireCsrf, cashierController.checkout);
router.get('/orders', cashierController.recentOrders);
router.post('/orders/:orderId/cancel', requireCsrf, cashierController.cancelOrder);

module.exports = router;

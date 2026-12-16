const router = require('express').Router();
const cashier = require('../controllers/cashierController');

router.get('/menu-items', cashier.menu);
router.get('/cashiers', cashier.cashiers);
router.post('/orders', cashier.checkout);

module.exports = router;

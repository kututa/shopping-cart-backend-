const express = require('express');

const adminController = require('../controllers/adminController');
const authenticate = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/adminMiddleware');
const validateMiddleware = require('../middleware/validateMiddleware');

const {
    paginationValidator,
    orderIdValidator
} = require('../validators/orderValidator');

const router = express.Router();

// All routes under /api/admin require administrator access.
router.use(authenticate, requireAdmin);

// GET /api/admin/dashboard
router.get('/dashboard', adminController.getDashboard);

// GET /api/admin/orders
router.get(
    '/orders',
    paginationValidator,
    validateMiddleware,
    adminController.getAllOrders
);

// GET /api/admin/orders/:id
router.get(
    '/orders/:id',
    orderIdValidator,
    validateMiddleware,
    adminController.getOrderDetails
);

module.exports = router;

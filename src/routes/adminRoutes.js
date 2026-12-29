const express = require('express');
const { param, query } = require('express-validator');

const adminController = require('../controllers/adminController');
const paymentReconciliationController = require('../controllers/paymentReconciliationController');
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

// Admin analytics
router.get('/analytics', adminController.getAnalytics);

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

// GET /api/admin/customers
router.get(
    '/customers',
    [
        ...paginationValidator,
        query('search')
            .optional()
            .trim()
            .isLength({ max: 150 })
            .withMessage('Search cannot exceed 150 characters')
    ],
    validateMiddleware,
    adminController.getAllCustomers
);

// GET /api/admin/customers/:id/orders
router.get(
    '/customers/:id/orders',
    [
        param('id')
            .isInt({ min: 1 })
            .withMessage('Invalid customer ID'),
        ...paginationValidator
    ],
    validateMiddleware,
    adminController.getCustomerOrders
);

// GET /api/admin/customers/:id
router.get(
    '/customers/:id',
    param('id')
        .isInt({ min: 1 })
        .withMessage('Invalid customer ID'),
    validateMiddleware,
    adminController.getCustomerDetails
);

// POST /api/admin/payments/reconcile
router.post(
    '/payments/reconcile',
    paymentReconciliationController.runReconciliation
);

module.exports = router;

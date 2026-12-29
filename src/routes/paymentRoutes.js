
const express = require('express');

const paymentController = require('../controllers/paymentController');
const authenticate = require('../middleware/authMiddleware');

const router = express.Router();

// All customer payment routes require authentication.
router.use(authenticate);

// Initiate an M-Pesa STK Push.
router.post(
    '/orders/:orderId/stk-push',
    paymentController.initiatePayment
);

// Retrieve payment attempts for an order.
router.get(
    '/orders/:orderId',
    paymentController.getOrderPayments
);

module.exports = router;

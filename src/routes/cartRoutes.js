
const express = require('express');

const cartController = require('../controllers/cartController');
const authenticate = require('../middleware/authMiddleware');
const validateMiddleware = require('../middleware/validateMiddleware');

const {
    productIdValidator,
    addCartItemValidator,
    updateCartItemValidator
} = require('../validators/cartValidator');

const router = express.Router();

// All cart endpoints require authentication
router.use(authenticate);

// GET /api/cart
router.get('/', cartController.getCart);

// POST /api/cart/items
router.post(
    '/items',
    addCartItemValidator,
    validateMiddleware,
    cartController.addItem
);

// PUT /api/cart/items/:productId
router.put(
    '/items/:productId',
    updateCartItemValidator,
    validateMiddleware,
    cartController.updateItem
);

// DELETE /api/cart/items/:productId
router.delete(
    '/items/:productId',
    productIdValidator,
    validateMiddleware,
    cartController.removeItem
);

// DELETE /api/cart
router.delete('/', cartController.emptyCart);

module.exports = router;


const { body, param } = require('express-validator');

const productIdValidator = [
    param('productId')
        .isInt({ min: 1 })
        .withMessage('Invalid product ID')
];

const addCartItemValidator = [
    body('productId')
        .notEmpty()
        .withMessage('Product ID is required')
        .isInt({ min: 1 })
        .withMessage('Product ID must be a positive integer')
        .toInt(),

    body('quantity')
        .notEmpty()
        .withMessage('Quantity is required')
        .isInt({ min: 1 })
        .withMessage('Quantity must be a positive integer')
        .toInt()
];

const updateCartItemValidator = [
    param('productId')
        .isInt({ min: 1 })
        .withMessage('Invalid product ID'),

    body('quantity')
        .notEmpty()
        .withMessage('Quantity is required')
        .isInt({ min: 1 })
        .withMessage('Quantity must be a positive integer')
        .toInt()
];

module.exports = {
    productIdValidator,
    addCartItemValidator,
    updateCartItemValidator
};

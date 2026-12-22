
const { param, body, query } = require('express-validator');

// Pagination validation
const paginationValidator = [
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer')
        .toInt(),

    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100')
        .toInt()
];

const orderIdValidator = [
    param('id')
        .isInt({ min: 1 })
        .withMessage('Invalid order ID')
];

const updateStatusValidator = [
    param('id')
        .isInt({ min: 1 })
        .withMessage('Invalid order ID'),

    body('status')
        .notEmpty()
        .withMessage('Order status is required')
        .isIn(['processing', 'shipped', 'delivered'])
        .withMessage('Invalid order status')
];

module.exports = {
    paginationValidator,
    orderIdValidator,
    updateStatusValidator
};

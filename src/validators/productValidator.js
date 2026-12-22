
const { body, param, query } = require('express-validator');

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

// Product search and filtering validation.
const productFiltersValidator = [
    query('search')
        .optional()
        .trim()
        .isLength({ max: 150 })
        .withMessage('Search cannot exceed 150 characters'),

    query('minPrice')
        .optional()
        .isFloat({ min: 0 })
        .withMessage('Minimum price must be a non-negative number')
        .toFloat(),

    query('maxPrice')
        .optional()
        .isFloat({ min: 0 })
        .withMessage('Maximum price must be a non-negative number')
        .toFloat()
        .custom((value, { req }) => {
            if (
                req.query.minPrice !== undefined &&
                req.query.minPrice !== '' &&
                !Number.isNaN(Number(req.query.minPrice)) &&
                Number(value) < Number(req.query.minPrice)
            ) {
                throw new Error(
                    'Maximum price must be greater than or equal to minimum price'
                );
            }

            return true;
        }),

    query('inStock')
        .optional()
        .isIn(['true', 'false'])
        .withMessage('Stock filter must be true or false')
];

const createProductValidator = [
    body('name')
        .trim()
        .notEmpty()
        .withMessage('Product name is required')
        .isLength({ max: 150 })
        .withMessage('Product name cannot exceed 150 characters'),

    body('description')
        .optional({ nullable: true })
        .isString()
        .withMessage('Description must be a string'),

    body('price')
        .notEmpty()
        .withMessage('Product price is required')
        .isFloat({ min: 0 })
        .withMessage('Price must be a non-negative number')
        .toFloat(),

    body('stockQuantity')
        .optional()
        .isInt({ min: 0 })
        .withMessage('Stock quantity must be a non-negative integer')
        .toInt(),

    body('imageUrl')
        .optional({ nullable: true })
        .isURL()
        .withMessage('Image URL must be valid')
];

const updateProductValidator = [
    param('id')
        .isInt({ min: 1 })
        .withMessage('Invalid product ID'),

    body('name')
        .optional()
        .trim()
        .notEmpty()
        .withMessage('Product name cannot be empty')
        .isLength({ max: 150 })
        .withMessage('Product name cannot exceed 150 characters'),

    body('description')
        .optional({ nullable: true })
        .isString()
        .withMessage('Description must be a string'),

    body('price')
        .optional()
        .isFloat({ min: 0 })
        .withMessage('Price must be a non-negative number')
        .toFloat(),

    body('stockQuantity')
        .optional()
        .isInt({ min: 0 })
        .withMessage('Stock quantity must be a non-negative integer')
        .toInt(),

    body('imageUrl')
        .optional({ nullable: true })
        .isURL()
        .withMessage('Image URL must be valid')
];

const productIdValidator = [
    param('id')
        .isInt({ min: 1 })
        .withMessage('Invalid product ID')
];

module.exports = {
    paginationValidator,
    productFiltersValidator,
    createProductValidator,
    updateProductValidator,
    productIdValidator
};

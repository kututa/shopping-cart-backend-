
const express = require('express');

const productController = require('../controllers/productController');
const authenticate = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/adminMiddleware');
const validateMiddleware = require('../middleware/validateMiddleware');
const uploadProductImage = require('../middleware/uploadMiddleware');

const {
    paginationValidator,
    productFiltersValidator,
    createProductValidator,
    updateProductValidator,
    productIdValidator
} = require('../validators/productValidator');

const router = express.Router();

// Public routes: customers can browse products.
router.get(
    '/',
    paginationValidator,
    productFiltersValidator,
    validateMiddleware,
    productController.getAllProducts
);

router.get(
    '/:id',
    productIdValidator,
    validateMiddleware,
    productController.getProductById
);

// Administrator-only product creation with optional image.
router.post(
    '/',
    authenticate,
    requireAdmin,
    uploadProductImage,
    createProductValidator,
    validateMiddleware,
    productController.createProduct
);

// Administrator-only product editing with optional replacement image.
router.put(
    '/:id',
    authenticate,
    requireAdmin,
    uploadProductImage,
    updateProductValidator,
    validateMiddleware,
    productController.updateProduct
);

// Administrator-only product deletion.
router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    productIdValidator,
    validateMiddleware,
    productController.deleteProduct
);

module.exports = router;

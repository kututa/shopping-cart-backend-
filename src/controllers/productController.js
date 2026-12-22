
const productService = require('../services/productService');

// GET all products with filtering and pagination.
const getAllProducts = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;

        const search =
            typeof req.query.search === 'string' && req.query.search.trim() !== ''
                ? req.query.search.trim()
                : undefined;

        const filters = {
            search,

            minPrice:
                req.query.minPrice === undefined
                    ? undefined
                    : Number(req.query.minPrice),

            maxPrice:
                req.query.maxPrice === undefined
                    ? undefined
                    : Number(req.query.maxPrice),

            inStock:
                req.query.inStock === undefined
                    ? undefined
                    : req.query.inStock === 'true'
        };

        const result = await productService.getAllProducts(
            page,
            limit,
            filters
        );

        res.status(200).json({
            success: true,
            data: result.products,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

// GET one product
const getProductById = async (req, res, next) => {
    try {
        const product = await productService.getProductById(req.params.id);

        res.status(200).json({
            success: true,
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// CREATE product
const createProduct = async (req, res, next) => {
    try {
        const productData = {
            ...req.body
        };

        if (req.file) {
            productData.imageUrl =
                `${req.protocol}://${req.get('host')}` +
                `/uploads/products/${req.file.filename}`;
        }

        const product = await productService.createProduct(productData);

        res.status(201).json({
            success: true,
            message: 'Product created successfully',
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// UPDATE product
const updateProduct = async (req, res, next) => {
    try {
        const productData = {
            ...req.body
        };

        if (req.file) {
            productData.imageUrl =
                `${req.protocol}://${req.get('host')}` +
                `/uploads/products/${req.file.filename}`;
        }

        if (Object.keys(productData).length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Provide at least one field to update'
            });
        }

        const product = await productService.updateProduct(
            req.params.id,
            productData
        );

        res.status(200).json({
            success: true,
            message: 'Product updated successfully',
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// DELETE product
const deleteProduct = async (req, res, next) => {
    try {
        await productService.deleteProduct(req.params.id);

        res.status(200).json({
            success: true,
            message: 'Product deleted successfully'
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAllProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct
};


const productRepository = require('../repositories/productRepository');

// Get products with filtering and pagination.
const getAllProducts = async (page = 1, limit = 10, filters = {}) => {
    const offset = (page - 1) * limit;

    const [products, totalItems] = await Promise.all([
        productRepository.findAllProducts(limit, offset, filters),
        productRepository.countAllProducts(filters)
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
        products,
        pagination: {
            currentPage: page,
            limit,
            totalItems,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1
        }
    };
};

const getProductById = async (id) => {
    const product = await productRepository.findProductById(id);

    if (!product) {
        const error = new Error('Product not found');
        error.statusCode = 404;
        throw error;
    }

    return product;
};

const createProduct = async (productData) => {
    return await productRepository.createProduct(productData);
};

const updateProduct = async (id, productData) => {
    const product = await productRepository.updateProduct(id, productData);

    if (!product) {
        const error = new Error('Product not found');
        error.statusCode = 404;
        throw error;
    }

    return product;
};

const deleteProduct = async (id) => {
    const deleted = await productRepository.deleteProduct(id);

    if (!deleted) {
        const error = new Error('Product not found');
        error.statusCode = 404;
        throw error;
    }
};

module.exports = {
    getAllProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct
};

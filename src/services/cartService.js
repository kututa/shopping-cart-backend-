
const pool = require('../config/database');
const cartRepository = require('../repositories/cartRepository');

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// View cart
const getCart = async (userId) => {
    const cart = await cartRepository.findCartByUserId(userId);

    if (!cart) {
        throw createError('Shopping cart not found', 404);
    }

    const items = await cartRepository.getCartItems(cart.id);

    const total = items.reduce(
        (sum, item) => sum + Number(item.subtotal),
        0
    );

    return {
        id: cart.id,
        items,
        total: total.toFixed(2)
    };
};

// Add product to cart
const addItemToCart = async (userId, productId, quantity) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const cart = await cartRepository.findCartByUserId(
            userId,
            client
        );

        if (!cart) {
            throw createError('Shopping cart not found', 404);
        }

        const product = await cartRepository.findActiveProductForUpdate(
            productId,
            client
        );

        if (!product) {
            throw createError('Product not found or inactive', 404);
        }

        const existingItem = await cartRepository.findCartItem(
            cart.id,
            productId,
            client
        );

        const newQuantity =
            Number(existingItem?.quantity || 0) + quantity;

        if (newQuantity > product.stock_quantity) {
            throw createError(
                `Only ${product.stock_quantity} units are available`,
                400
            );
        }

        const item = await cartRepository.addItem(
            cart.id,
            productId,
            quantity,
            client
        );

        await client.query('COMMIT');

        return item;

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

// Update cart item quantity
const updateCartItem = async (userId, productId, quantity) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const cart = await cartRepository.findCartByUserId(
            userId,
            client
        );

        if (!cart) {
            throw createError('Shopping cart not found', 404);
        }

        const product = await cartRepository.findActiveProductForUpdate(
            productId,
            client
        );

        if (!product) {
            throw createError('Product not found or inactive', 404);
        }

        if (quantity > product.stock_quantity) {
            throw createError(
                `Only ${product.stock_quantity} units are available`,
                400
            );
        }

        const existingItem = await cartRepository.findCartItem(
            cart.id,
            productId,
            client
        );

        if (!existingItem) {
            throw createError('Product is not in your cart', 404);
        }

        const item = await cartRepository.updateItemQuantity(
            cart.id,
            productId,
            quantity,
            client
        );

        await client.query('COMMIT');

        return item;

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

// Remove item from cart
const removeCartItem = async (userId, productId) => {
    const cart = await cartRepository.findCartByUserId(userId);

    if (!cart) {
        throw createError('Shopping cart not found', 404);
    }

    const removed = await cartRepository.removeItem(
        cart.id,
        productId
    );

    if (!removed) {
        throw createError('Product is not in your cart', 404);
    }
};

// Empty cart
const emptyCart = async (userId) => {
    const cart = await cartRepository.findCartByUserId(userId);

    if (!cart) {
        throw createError('Shopping cart not found', 404);
    }

    await cartRepository.clearCart(cart.id);
};

module.exports = {
    getCart,
    addItemToCart,
    updateCartItem,
    removeCartItem,
    emptyCart
};

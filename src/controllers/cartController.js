
const cartService = require('../services/cartService');

// GET /api/cart
const getCart = async (req, res, next) => {
    try {
        const cart = await cartService.getCart(req.user.userId);

        res.status(200).json({
            success: true,
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/cart/items
const addItem = async (req, res, next) => {
    try {
        const item = await cartService.addItemToCart(
            req.user.userId,
            req.body.productId,
            req.body.quantity
        );

        res.status(201).json({
            success: true,
            message: 'Product added to cart successfully',
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// PUT /api/cart/items/:productId
const updateItem = async (req, res, next) => {
    try {
        const item = await cartService.updateCartItem(
            req.user.userId,
            req.params.productId,
            req.body.quantity
        );

        res.status(200).json({
            success: true,
            message: 'Cart item updated successfully',
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/cart/items/:productId
const removeItem = async (req, res, next) => {
    try {
        await cartService.removeCartItem(
            req.user.userId,
            req.params.productId
        );

        res.status(200).json({
            success: true,
            message: 'Product removed from cart successfully'
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/cart
const emptyCart = async (req, res, next) => {
    try {
        await cartService.emptyCart(req.user.userId);

        res.status(200).json({
            success: true,
            message: 'Shopping cart emptied successfully'
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getCart,
    addItem,
    updateItem,
    removeItem,
    emptyCart
};

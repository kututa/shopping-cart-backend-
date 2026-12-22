
const orderService = require('../services/orderService');

// POST /api/orders/checkout
const checkout = async (req, res, next) => {
    try {
        const order = await orderService.checkout(req.user.userId);

        res.status(201).json({
            success: true,
            message: 'Order placed successfully',
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/orders
const getOrderHistory = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;

        const result = await orderService.getOrderHistory(
            req.user.userId,
            page,
            limit
        );

        res.status(200).json({
            success: true,
            data: result.orders,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/orders/:id
const getOrderById = async (req, res, next) => {
    try {
        const order = await orderService.getOrderById(
            req.params.id,
            req.user.userId
        );

        res.status(200).json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/orders/:id/cancel
const cancelOrder = async (req, res, next) => {
    try {
        const order = await orderService.cancelOrder(
            req.params.id,
            req.user.userId
        );

        res.status(200).json({
            success: true,
            message: 'Order cancelled successfully',
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/orders/:id/status
const updateStatus = async (req, res, next) => {
    try {
        const order = await orderService.updateStatus(
            req.params.id,
            req.body.status
        );

        res.status(200).json({
            success: true,
            message: 'Order status updated successfully',
            data: order
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    checkout,
    getOrderHistory,
    getOrderById,
    cancelOrder,
    updateStatus
};

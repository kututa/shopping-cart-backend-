const adminService = require('../services/adminService');

// GET /api/admin/dashboard
const getDashboard = async (req, res, next) => {
    try {
        const dashboard = await adminService.getDashboardData();

        res.status(200).json({
            success: true,
            data: dashboard
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/admin/orders
const getAllOrders = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;
        const status = req.query.status || null;

        const result = await adminService.getAllOrders(
            page,
            limit,
            status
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

// GET /api/admin/orders/:id
const getOrderDetails = async (req, res, next) => {
    try {
        const order = await adminService.getOrderDetails(req.params.id);

        res.status(200).json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDashboard,
    getAllOrders,
    getOrderDetails
};

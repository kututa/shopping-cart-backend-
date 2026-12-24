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

// GET /api/admin/customers
const getAllCustomers = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;
        const search = (req.query.search || '').trim();

        const result = await adminService.getAllCustomers(
            page,
            limit,
            search
        );

        res.status(200).json({
            success: true,
            data: result.customers,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/admin/customers/:id
const getCustomerDetails = async (req, res, next) => {
    try {
        const customer = await adminService.getCustomerDetails(
            req.params.id
        );

        res.status(200).json({
            success: true,
            data: customer
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/admin/customers/:id/orders
const getCustomerOrders = async (req, res, next) => {
    try {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 10;

        const result = await adminService.getCustomerOrders(
            Number(req.params.id),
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

// Get admin analytics reports.
const getAnalytics = async (req, res, next) => {
    try {
        const {
            startDate,
            endDate,
            groupBy = 'day',
            limit = 10
        } = req.query;

        const analytics = await adminService.getAnalyticsData({
            startDate,
            endDate,
            groupBy,
            limit
        });

        res.status(200).json({
            success: true,
            message: 'Analytics retrieved successfully',
            data: analytics
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDashboard,
    getAllOrders,
    getOrderDetails,
    getAllCustomers,
    getCustomerDetails,
    getCustomerOrders,
    getAnalytics
};

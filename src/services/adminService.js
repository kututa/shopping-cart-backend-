const adminRepository = require('../repositories/adminRepository');

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Get all administrator dashboard data.
const getDashboardData = async () => {
    const [statistics, recentOrders] = await Promise.all([
        adminRepository.getDashboardStatistics(),
        adminRepository.getRecentOrders(5)
    ]);

    return {
        statistics,
        recentOrders
    };
};

// Get all customer orders with pagination and optional status filtering.
const getAllOrders = async (page = 1, limit = 10, status = null) => {
    const allowedStatuses = [
        'pending',
        'processing',
        'shipped',
        'delivered',
        'cancelled'
    ];

    if (status && !allowedStatuses.includes(status)) {
        throw createError('Invalid order status filter', 400);
    }

    const offset = (page - 1) * limit;

    const [orders, totalItems] = await Promise.all([
        adminRepository.getAllOrders(limit, offset, status),
        adminRepository.countAllOrders(status)
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
        orders,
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

// Get one order with customer information and purchased items.
const getOrderDetails = async (orderId) => {
    const order = await adminRepository.findAdminOrderById(orderId);

    if (!order) {
        throw createError('Order not found', 404);
    }

    const items = await adminRepository.findAdminOrderItems(orderId);

    return {
        ...order,
        items
    };
};

module.exports = {
    getDashboardData,
    getAllOrders,
    getOrderDetails
};

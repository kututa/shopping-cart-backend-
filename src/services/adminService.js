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

// Get customers with pagination and search.
const getAllCustomers = async (page = 1, limit = 10, search = '') => {
    if (!Number.isInteger(page) || page < 1) {
        throw createError('Page must be a positive integer', 400);
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw createError('Limit must be between 1 and 100', 400);
    }

    const offset = (page - 1) * limit;

    const [customers, totalItems] = await Promise.all([
        adminRepository.getAllCustomers(limit, offset, search),
        adminRepository.countAllCustomers(search)
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
        customers,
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

// Get one customer's details.
const getCustomerDetails = async (customerId) => {
    const customer = await adminRepository.findAdminCustomerById(customerId);

    if (!customer) {
        throw createError('Customer not found', 404);
    }

    return customer;
};

// Get a customer's order history.
const getCustomerOrders = async (
    customerId,
    page = 1,
    limit = 10
) => {
    if (!Number.isInteger(page) || page < 1) {
        throw createError('Page must be a positive integer', 400);
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw createError('Limit must be between 1 and 100', 400);
    }

    const customer = await adminRepository.findAdminCustomerById(customerId);

    if (!customer) {
        throw createError('Customer not found', 404);
    }

    const offset = (page - 1) * limit;

    const [orders, totalItems] = await Promise.all([
        adminRepository.getCustomerOrders(customerId, limit, offset),
        adminRepository.countCustomerOrders(customerId)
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

module.exports = {
    getDashboardData,
    getAllOrders,
    getOrderDetails,
    getAllCustomers,
    getCustomerDetails,
    getCustomerOrders
};

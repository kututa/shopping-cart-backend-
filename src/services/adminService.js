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

// Retrieve admin analytics with validated date filters.
const getAnalyticsData = async ({
    startDate,
    endDate,
    groupBy = 'day',
    limit = 10
} = {}) => {
    // Default date range: last 30 days, including today.
    const today = new Date().toISOString().slice(0, 10);

    const defaultStart = new Date();
    defaultStart.setUTCDate(defaultStart.getUTCDate() - 29);

    startDate = startDate || defaultStart.toISOString().slice(0, 10);
    endDate = endDate || today;

    // Validate date format and actual calendar dates.
    const isValidDate = (date) => {
        if (typeof date !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return false;
        }

        const parsed = new Date(`${date}T00:00:00.000Z`);

        return !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
        throw createError(
            'Invalid date. Use YYYY-MM-DD format.',
            400
        );
    }

    if (startDate > endDate) {
        throw createError(
            'Start date cannot be after end date.',
            400
        );
    }

    // Validate analytics grouping.
    const allowedGroupings = ['day', 'week', 'month'];

    if (!allowedGroupings.includes(groupBy)) {
        throw createError(
            'Invalid grouping. Use day, week or month.',
            400
        );
    }

    // Validate best-selling product limit.
    limit = Number(limit);

    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        throw createError(
            'Limit must be an integer between 1 and 50.',
            400
        );
    }

    // Retrieve all analytics reports concurrently.
    const [
        salesOverview,
        salesTrend,
        orderStatus,
        bestSellingProducts,
        customerRegistrations
    ] = await Promise.all([
        adminRepository.getSalesOverview(startDate, endDate),

        adminRepository.getSalesTrend(
            startDate,
            endDate,
            groupBy
        ),

        adminRepository.getOrderStatusAnalytics(
            startDate,
            endDate
        ),

        adminRepository.getBestSellingProducts(
            startDate,
            endDate,
            limit
        ),

        adminRepository.getCustomerRegistrationTrend(
            startDate,
            endDate,
            groupBy
        )
    ]);

    return {
        filters: {
            startDate,
            endDate,
            groupBy,
            limit
        },

        salesOverview,
        salesTrend,
        orderStatus,
        bestSellingProducts,
        customerRegistrations
    };
};

module.exports = {
    getDashboardData,
    getAllOrders,
    getOrderDetails,
    getAllCustomers,
    getCustomerDetails,
    getCustomerOrders,
    getAnalyticsData
};
// end of file

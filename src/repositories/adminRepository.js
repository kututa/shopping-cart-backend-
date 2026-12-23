const pool = require('../config/database');

// Retrieve store-wide dashboard statistics.
const getDashboardStatistics = async () => {
    const result = await pool.query(`
        SELECT
            (
                SELECT COUNT(*)::int
                FROM products
                WHERE is_active = TRUE
            ) AS total_products,

            (
                SELECT COUNT(*)::int
                FROM users
                WHERE role = 'customer'
            ) AS total_customers,

            (
                SELECT COUNT(*)::int
                FROM orders
            ) AS total_orders,

            (
                SELECT COUNT(*)::int
                FROM orders
                WHERE status = 'pending'
            ) AS pending_orders,

            (
                SELECT COUNT(*)::int
                FROM orders
                WHERE status = 'processing'
            ) AS processing_orders,

            (
                SELECT COUNT(*)::int
                FROM orders
                WHERE status = 'shipped'
            ) AS shipped_orders,

            (
                SELECT COUNT(*)::int
                FROM orders
                WHERE status = 'delivered'
            ) AS delivered_orders,

            (
                SELECT COUNT(*)::int
                FROM orders
                WHERE status = 'cancelled'
            ) AS cancelled_orders,

            (
                SELECT COALESCE(SUM(total_amount), 0)::numeric(14, 2)
                FROM orders
                WHERE status <> 'cancelled'
            ) AS non_cancelled_order_value
    `);

    return result.rows[0];
};

// Retrieve the five most recent customer orders.
const getRecentOrders = async (limit = 5) => {
    const result = await pool.query(
        `SELECT
            o.id,
            o.user_id,
            o.total_amount,
            o.status,
            o.created_at,
            u.first_name,
            u.last_name,
            u.email
         FROM orders o
         JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $1`,
        [limit]
    );

    return result.rows;
};

// Retrieve all customer orders with optional status filtering.
const getAllOrders = async (limit, offset, status = null) => {
    const result = await pool.query(
        `SELECT
            o.id,
            o.user_id,
            o.total_amount,
            o.status,
            o.created_at,
            o.updated_at,
            u.first_name,
            u.last_name,
            u.email
         FROM orders o
         JOIN users u ON u.id = o.user_id
         WHERE ($1::varchar IS NULL OR o.status = $1)
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $2 OFFSET $3`,
        [status, limit, offset]
    );

    return result.rows;
};

// Count all orders matching the optional status filter.
const countAllOrders = async (status = null) => {
    const result = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM orders
         WHERE ($1::varchar IS NULL OR status = $1)`,
        [status]
    );

    return result.rows[0].total;
};

// Retrieve one order together with its customer information.
const findAdminOrderById = async (orderId) => {
    const result = await pool.query(
        `SELECT
            o.id,
            o.user_id,
            o.total_amount,
            o.status,
            o.created_at,
            o.updated_at,
            u.first_name,
            u.last_name,
            u.email
         FROM orders o
         JOIN users u ON u.id = o.user_id
         WHERE o.id = $1`,
        [orderId]
    );

    return result.rows[0] || null;
};

// Retrieve purchased items for an administrator's order details.
const findAdminOrderItems = async (orderId) => {
    const result = await pool.query(
        `SELECT
            oi.id,
            oi.product_id,
            p.name,
            oi.quantity,
            oi.unit_price,
            (oi.quantity * oi.unit_price) AS subtotal
         FROM order_items oi
         JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = $1
         ORDER BY oi.id`,
        [orderId]
    );

    return result.rows;
};

// Retrieve customers with search and pagination.
const getAllCustomers = async (limit, offset, search = '') => {
    const searchTerm = `%${search}%`;

    const result = await pool.query(
        `SELECT
            u.id,
            u.first_name,
            u.last_name,
            u.email,
            u.created_at,
            COALESCE(order_summary.total_orders, 0)::int AS total_orders,
            COALESCE(order_summary.total_spent, 0)::numeric(14, 2) AS total_spent
         FROM users u
         LEFT JOIN (
            SELECT
                user_id,
                COUNT(*) AS total_orders,
                SUM(
                    CASE
                        WHEN status <> 'cancelled' THEN total_amount
                        ELSE 0
                    END
                ) AS total_spent
            FROM orders
            GROUP BY user_id
         ) order_summary ON order_summary.user_id = u.id
         WHERE u.role = 'customer'
           AND (
                $1 = ''
                OR u.first_name ILIKE $2
                OR u.last_name ILIKE $2
                OR u.email ILIKE $2
                OR (u.first_name || ' ' || u.last_name) ILIKE $2
           )
         ORDER BY u.created_at DESC, u.id DESC
         LIMIT $3 OFFSET $4`,
        [search, searchTerm, limit, offset]
    );

    return result.rows;
};

// Count customers matching the search.
const countAllCustomers = async (search = '') => {
    const searchTerm = `%${search}%`;

    const result = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM users
         WHERE role = 'customer'
           AND (
                $1 = ''
                OR first_name ILIKE $2
                OR last_name ILIKE $2
                OR email ILIKE $2
                OR (first_name || ' ' || last_name) ILIKE $2
           )`,
        [search, searchTerm]
    );

    return result.rows[0].total;
};

// Retrieve one customer's account and order summary.
const findAdminCustomerById = async (customerId) => {
    const result = await pool.query(
        `SELECT
            u.id,
            u.first_name,
            u.last_name,
            u.email,
            u.created_at,
            u.updated_at,
            COALESCE(order_summary.total_orders, 0)::int AS total_orders,
            COALESCE(order_summary.total_spent, 0)::numeric(14, 2) AS total_spent
         FROM users u
         LEFT JOIN (
            SELECT
                user_id,
                COUNT(*) AS total_orders,
                SUM(
                    CASE
                        WHEN status <> 'cancelled' THEN total_amount
                        ELSE 0
                    END
                ) AS total_spent
            FROM orders
            GROUP BY user_id
         ) order_summary ON order_summary.user_id = u.id
         WHERE u.id = $1
           AND u.role = 'customer'`,
        [customerId]
    );

    return result.rows[0] || null;
};

// Retrieve a customer's orders for the admin.
const getCustomerOrders = async (customerId, limit, offset) => {
    const result = await pool.query(
        `SELECT
            id,
            user_id,
            total_amount,
            status,
            created_at,
            updated_at
         FROM orders
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2 OFFSET $3`,
        [customerId, limit, offset]
    );

    return result.rows;
};

// Count a customer's orders.
const countCustomerOrders = async (customerId) => {
    const result = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM orders
         WHERE user_id = $1`,
        [customerId]
    );

    return result.rows[0].total;
};

module.exports = {
    getDashboardStatistics,
    getRecentOrders,
    getAllOrders,
    countAllOrders,
    findAdminOrderById,
    findAdminOrderItems,
    getAllCustomers,
    countAllCustomers,
    findAdminCustomerById,
    getCustomerOrders,
    countCustomerOrders
};


const pool = require("../config/database");

// Get the user's cart items and lock their product rows
const getCartItemsForCheckout = async (cartId, client) => {
  const result = await client.query(
    `SELECT
        ci.product_id,
        ci.quantity,
        p.name,
        p.price,
        p.stock_quantity,
        p.is_active
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1
     ORDER BY p.id
     FOR UPDATE OF p`,
    [cartId],
  );

  return result.rows;
};

// Calculate the total using PostgreSQL NUMERIC arithmetic
const calculateCartTotal = async (cartId, client) => {
  const result = await client.query(
    `SELECT COALESCE(
        SUM(p.price * ci.quantity), 0
     )::NUMERIC(12, 2) AS total_amount
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.cart_id = $1`,
    [cartId],
  );

  return result.rows[0].total_amount;
};

// Create an order
const createOrder = async (userId, totalAmount, client) => {
  const result = await client.query(
    `INSERT INTO orders (user_id, total_amount)
     VALUES ($1, $2)
     RETURNING *`,
    [userId, totalAmount],
  );

  return result.rows[0];
};

// Create an order item
const createOrderItem = async (
  orderId,
  productId,
  quantity,
  unitPrice,
  client,
) => {
  const result = await client.query(
    `INSERT INTO order_items (
        order_id, product_id, quantity, unit_price
     )
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [orderId, productId, quantity, unitPrice],
  );

  return result.rows[0];
};

// Reduce product stock
const reduceProductStock = async (productId, quantity, client) => {
  const result = await client.query(
    `UPDATE products
     SET stock_quantity = stock_quantity - $1,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
       AND is_active = TRUE
       AND stock_quantity >= $1
     RETURNING id, stock_quantity`,
    [quantity, productId],
  );

  return result.rows[0] || null;
};

// Clear the cart after successful checkout
const clearCart = async (cartId, client) => {
  await client.query(
    "DELETE FROM cart_items WHERE cart_id = $1",
    [cartId],
  );
};

// Get a user's order history with pagination
const findOrdersByUserId = async (userId, limit, offset) => {
  const result = await pool.query(
    `SELECT id, total_amount, status, created_at, updated_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );

  return result.rows;
};

// Count orders belonging to a user
const countOrdersByUserId = async (userId) => {
  const result = await pool.query(
    `SELECT COUNT(*) AS total
     FROM orders
     WHERE user_id = $1`,
    [userId],
  );

  return Number(result.rows[0].total);
};

// Find one order belonging to a specific user
const findOrderByIdAndUserId = async (orderId, userId) => {
  const result = await pool.query(
    `SELECT
        id,
        user_id,
        total_amount,
        status,
        payment_status,
        created_at,
        updated_at
     FROM orders
     WHERE id = $1 AND user_id = $2`,
    [orderId, userId],
  );

  return result.rows[0] || null;
};

// Get items belonging to an order
const findOrderItems = async (orderId) => {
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
    [orderId],
  );

  return result.rows;
};

// Find and lock an order during management operations
const findOrderForUpdate = async (orderId, client) => {
  const result = await client.query(
    `SELECT *
     FROM orders
     WHERE id = $1
     FOR UPDATE`,
    [orderId],
  );

  return result.rows[0] || null;
};

// Get items belonging to an order
const getItemsForCancellation = async (orderId, client) => {
  const result = await client.query(
    `SELECT product_id, quantity
     FROM order_items
     WHERE order_id = $1
     ORDER BY product_id`,
    [orderId],
  );

  return result.rows;
};

// Get and lock products belonging to an order before reserving stock again.
const getItemsForStockReservation = async (orderId, client) => {
  const result = await client.query(
    `SELECT
        oi.product_id,
        oi.quantity,
        p.name,
        p.stock_quantity,
        p.is_active
     FROM order_items oi
     INNER JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY p.id
     FOR UPDATE OF p`,
    [orderId]
  );

  return result.rows;
};

// Update whether an order currently has stock reserved.
const updateOrderStockReservation = async (orderId, reserved, client) => {
  const result = await client.query(
    `UPDATE orders
     SET stock_reserved = $1,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id, stock_reserved`,
    [reserved, orderId]
  );

  return result.rows[0] || null;
};

// Restore stock when an order is cancelled
const restoreProductStock = async (productId, quantity, client) => {
  await client.query(
    `UPDATE products
     SET stock_quantity = stock_quantity + $1,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [quantity, productId],
  );
};

// Update order status
const updateOrderStatus = async (orderId, status, client) => {
  const result = await client.query(
    `UPDATE orders
     SET status = $1,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING *`,
    [status, orderId],
  );

  return result.rows[0];
};

module.exports = {
  getCartItemsForCheckout,
  calculateCartTotal,
  createOrder,
  createOrderItem,
  reduceProductStock,
  clearCart,
  findOrdersByUserId,
  countOrdersByUserId,
  findOrderByIdAndUserId,
  findOrderItems,
  findOrderForUpdate,
  getItemsForCancellation,
  getItemsForStockReservation,
  updateOrderStockReservation,
  restoreProductStock,
  updateOrderStatus,
};

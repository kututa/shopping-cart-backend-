
const pool = require('../config/database');

// Find a user's cart
const findCartByUserId = async (userId, client = pool) => {
    const result = await client.query(
        'SELECT * FROM carts WHERE user_id = $1',
        [userId]
    );

    return result.rows[0] || null;
};

// Retrieve cart items and their current product prices
const getCartItems = async (cartId, client = pool) => {
    const result = await client.query(
        `SELECT
            ci.id,
            ci.product_id,
            p.name,
            p.description,
            p.price,
            ci.quantity,
            (p.price * ci.quantity) AS subtotal
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         WHERE ci.cart_id = $1
         ORDER BY ci.created_at DESC`,
        [cartId]
    );

    return result.rows;
};

// Find and lock an active product during cart modifications
const findActiveProductForUpdate = async (productId, client) => {
    const result = await client.query(
        `SELECT id, name, price, stock_quantity
         FROM products
         WHERE id = $1 AND is_active = TRUE
         FOR UPDATE`,
        [productId]
    );

    return result.rows[0] || null;
};

// Find an existing cart item
const findCartItem = async (cartId, productId, client) => {
    const result = await client.query(
        `SELECT * FROM cart_items
         WHERE cart_id = $1 AND product_id = $2`,
        [cartId, productId]
    );

    return result.rows[0] || null;
};

// Add an item or increase its existing quantity
const addItem = async (cartId, productId, quantity, client) => {
    const result = await client.query(
        `INSERT INTO cart_items (cart_id, product_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (cart_id, product_id)
         DO UPDATE SET
            quantity = cart_items.quantity + EXCLUDED.quantity,
            updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [cartId, productId, quantity]
    );

    return result.rows[0];
};

// Set an item's quantity
const updateItemQuantity = async (
    cartId,
    productId,
    quantity,
    client
) => {
    const result = await client.query(
        `UPDATE cart_items
         SET quantity = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE cart_id = $2 AND product_id = $3
         RETURNING *`,
        [quantity, cartId, productId]
    );

    return result.rows[0] || null;
};

// Remove one item
const removeItem = async (cartId, productId, client = pool) => {
    const result = await client.query(
        `DELETE FROM cart_items
         WHERE cart_id = $1 AND product_id = $2`,
        [cartId, productId]
    );

    return result.rowCount > 0;
};

// Empty the cart
const clearCart = async (cartId, client = pool) => {
    await client.query(
        'DELETE FROM cart_items WHERE cart_id = $1',
        [cartId]
    );
};

module.exports = {
    findCartByUserId,
    getCartItems,
    findActiveProductForUpdate,
    findCartItem,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart
    
};

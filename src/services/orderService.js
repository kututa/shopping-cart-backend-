const pool = require("../config/database");

const cartRepository = require("../repositories/cartRepository");
const orderRepository = require("../repositories/orderRepository");
const paymentRepository = require("../repositories/paymentRepository");

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Checkout
const checkout = async (userId) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Find the authenticated user's cart
    const cart = await cartRepository.findCartByUserId(userId, client);

    if (!cart) {
      throw createError("Shopping cart not found", 404);
    }

    // Lock product rows and retrieve cart items
    const items = await orderRepository.getCartItemsForCheckout(
      cart.id,
      client,
    );

    if (items.length === 0) {
      throw createError("Your shopping cart is empty", 400);
    }

    // Validate product status and available stock
    for (const item of items) {
      if (!item.is_active) {
        throw createError(`${item.name} is no longer available`, 400);
      }

      if (item.quantity > item.stock_quantity) {
        throw createError(
          `Insufficient stock for ${item.name}. Available: ${item.stock_quantity}`,
          400,
        );
      }
    }

    // Calculate total using database prices
    const totalAmount = await orderRepository.calculateCartTotal(
      cart.id,
      client,
    );

    // Create the order
    const order = await orderRepository.createOrder(
      userId,
      totalAmount,
      client,
    );

    // Create order items and reduce product stock
    for (const item of items) {
      await orderRepository.createOrderItem(
        order.id,
        item.product_id,
        item.quantity,
        item.price,
        client,
      );

      const updatedProduct = await orderRepository.reduceProductStock(
        item.product_id,
        item.quantity,
        client,
      );

      if (!updatedProduct) {
        throw createError(`Unable to reserve stock for ${item.name}`, 409);
      }
    }

    // Empty the cart only after all order operations succeed
    await orderRepository.clearCart(cart.id, client);

    await client.query("COMMIT");

    return {
      ...order,
      items: items.map((item) => ({
        product_id: item.product_id,
        name: item.name,
        quantity: item.quantity,
        unit_price: item.price,
        subtotal: (Number(item.price) * Number(item.quantity)).toFixed(2),
      })),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Get order history

const getOrderHistory = async (userId, page = 1, limit = 10) => {
  const offset = (page - 1) * limit;

  const [orders, totalItems] = await Promise.all([
    orderRepository.findOrdersByUserId(userId, limit, offset),
    orderRepository.countOrdersByUserId(userId)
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


// Get one order
const getOrderById = async (orderId, userId) => {
  const order = await orderRepository.findOrderByIdAndUserId(orderId, userId);

  if (!order) {
    throw createError("Order not found", 404);
  }

  const items = await orderRepository.findOrderItems(order.id);

  return {
    ...order,
    items,
  };
};

// Cancel an order safely and restore reserved stock only once.
const cancelOrder = async (orderId, userId) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const order = await orderRepository.findOrderForUpdate(
      orderId,
      client
    );

    if (!order || String(order.user_id) !== String(userId)) {
      throw createError("Order not found", 404);
    }

    if (order.status !== "pending") {
      throw createError("Only pending orders can be cancelled", 409);
    }

    // Never cancel while an M-Pesa payment attempt is unresolved.
    const pendingPayment = await paymentRepository.findPendingPayment(
      order.id,
      client
    );

    if (pendingPayment) {
      throw createError(
        "This order cannot be cancelled while payment confirmation is pending.",
        409
      );
    }

    // Restore stock only if this order currently holds a reservation.
    if (order.stock_reserved) {
      const items = await orderRepository.getItemsForCancellation(
        order.id,
        client
      );

      for (const item of items) {
        await orderRepository.restoreProductStock(
          item.product_id,
          item.quantity,
          client
        );
      }

      await orderRepository.updateOrderStockReservation(
        order.id,
        false,
        client
      );
    }

    const cancelledOrder = await orderRepository.updateOrderStatus(
      order.id,
      "cancelled",
      client
    );

    await client.query("COMMIT");

    return cancelledOrder;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Update order status (administrator only)
const updateStatus = async (orderId, newStatus) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const order = await orderRepository.findOrderForUpdate(orderId, client);

    if (!order) {
      throw createError("Order not found", 404);
    }

    if (
      newStatus === "processing" &&
      order.payment_status !== "paid"
    ) {
      throw createError(
        "This order cannot be processed because payment has not been confirmed.",
        409,
      );
    }

    const allowedTransitions = {
      pending: ["processing"],
      processing: ["shipped"],
      shipped: ["delivered"],
    };

    const allowed = allowedTransitions[order.status] || [];

    if (!allowed.includes(newStatus)) {
      throw createError(
        `Cannot change order status from ${order.status} to ${newStatus}`,
        409,
      );
    }

    const updatedOrder = await orderRepository.updateOrderStatus(
      order.id,
      newStatus,
      client,
    );

    await client.query("COMMIT");

    return updatedOrder;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  checkout,
  getOrderHistory,
  getOrderById,
  cancelOrder,
  updateStatus,
};

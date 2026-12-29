
const pool = require('../config/database');

// Find an order belonging to a customer and lock it for payment operations.
const findOrderForPayment = async (orderId, userId, client) => {
    const result = await client.query(
        `SELECT
            id,
            user_id,
            total_amount,
            status,
            payment_status,
            stock_reserved
         FROM orders
         WHERE id = $1
           AND user_id = $2
         FOR UPDATE`,
        [orderId, userId]
    );

    return result.rows[0] || null;
};

// Check whether the order already has an active payment request.
const findPendingPayment = async (orderId, client) => {
    const result = await client.query(
        `SELECT *
         FROM payments
         WHERE order_id = $1
           AND status = 'pending'
         ORDER BY created_at DESC
         LIMIT 1`,
        [orderId]
    );

    return result.rows[0] || null;
};

// Create a payment attempt before contacting Safaricom.
const createPayment = async (
    orderId,
    phoneNumber,
    amount,
    client
) => {
    const result = await client.query(
        `INSERT INTO payments (
            order_id,
            phone_number,
            amount,
            payment_method,
            status
         )
         VALUES ($1, $2, $3, 'mpesa', 'pending')
         RETURNING *`,
        [orderId, phoneNumber, amount]
    );

    return result.rows[0];
};

// Save Safaricom's STK Push request identifiers.
const updatePaymentRequest = async (
    paymentId,
    merchantRequestId,
    checkoutRequestId
) => {
    const result = await pool.query(
        `UPDATE payments
         SET merchant_request_id = $1,
             checkout_request_id = $2,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $3
         RETURNING *`,
        [merchantRequestId, checkoutRequestId, paymentId]
    );

    return result.rows[0] || null;
};

// Record an initiation failure.
const markPaymentInitiationFailed = async (
    paymentId,
    description
) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const paymentResult = await client.query(
            `UPDATE payments
             SET status = 'failed',
                 result_description = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
               AND status = 'pending'
             RETURNING order_id`,
            [description, paymentId]
        );

        if (paymentResult.rows.length > 0) {
            await client.query(
                `UPDATE orders
                 SET payment_status = 'failed',
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1
                   AND payment_status <> 'paid'`,
                [paymentResult.rows[0].order_id]
            );
        }

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

// Retrieve payment information for a customer's order.
const findPaymentByOrderAndUser = async (orderId, userId) => {
    const result = await pool.query(
        `SELECT
            p.id,
            p.order_id,
            p.phone_number,
            p.amount,
            p.payment_method,
            p.status,
            p.mpesa_receipt_number,
            p.result_description,
            p.created_at,
            p.updated_at
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         WHERE p.order_id = $1
           AND o.user_id = $2
         ORDER BY p.created_at DESC, p.id DESC`,
        [orderId, userId]
    );

    return result.rows;
};

// Update the payment status on the related order.
const updateOrderPaymentStatus = async (orderId, status, client) => {
    const result = await client.query(
        `UPDATE orders
         SET payment_status = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, payment_status`,
        [status, orderId]
    );

    return result.rows[0] || null;
};

/*
 * Find and lock a payment and its associated order.
 * Both records are locked to prevent concurrent callback updates.
 */
const findPaymentForCallback = async (checkoutRequestId, client) => {
    const result = await client.query(
        `SELECT
            p.*,
            o.total_amount AS order_total,
            o.payment_status AS order_payment_status,
            o.status AS order_status,
            o.stock_reserved,
            o.user_id
         FROM payments p
         INNER JOIN orders o ON o.id = p.order_id
         WHERE p.checkout_request_id = $1
         FOR UPDATE OF p, o`,
        [checkoutRequestId]
    );

    return result.rows[0] || null;
};

/*
 * Save callback information without overwriting a completed payment.
 */
const updatePaymentFromCallback = async (
    paymentId,
    {
        status,
        resultCode,
        resultDescription,
        receiptNumber,
        callbackPayload
    },
    client
) => {
    const result = await client.query(
        `UPDATE payments
         SET status = $1,
             result_code = $2,
             result_description = $3,
             mpesa_receipt_number = $4,
             callback_payload = $5,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $6
           AND status = 'pending'
         RETURNING *`,
        [
            status,
            resultCode,
            resultDescription,
            receiptNumber || null,
            JSON.stringify(callbackPayload),
            paymentId
        ]
    );

    return result.rows[0] || null;
};

// Find a payment using Safaricom's unique checkout request ID.
const findPaymentByCheckoutRequestId = async (checkoutRequestId) => {
    const result = await pool.query(
        `SELECT
            id,
            order_id,
            phone_number,
            amount,
            status,
            checkout_request_id,
            mpesa_receipt_number
         FROM payments
         WHERE checkout_request_id = $1
         LIMIT 1`,
        [checkoutRequestId]
    );

    return result.rows[0] || null;
};

// Find pending payments that have callback evidence available for reconciliation.
const findPendingPaymentsForReconciliation = async (limit = 20) => {
    const result = await pool.query(
        `SELECT
            id,
            order_id,
            checkout_request_id,
            callback_payload,
            created_at,
            updated_at
         FROM payments
         WHERE status = 'pending'
           AND checkout_request_id IS NOT NULL
           AND callback_payload IS NOT NULL
         ORDER BY updated_at ASC
         LIMIT $1`,
        [limit]
    );

    return result.rows;
};

module.exports = {
    findOrderForPayment,
    findPendingPayment,
    createPayment,
    updatePaymentRequest,
    markPaymentInitiationFailed,
    findPaymentByOrderAndUser,
    updateOrderPaymentStatus,
    findPaymentForCallback,
    updatePaymentFromCallback,
    findPaymentByCheckoutRequestId,
    findPendingPaymentsForReconciliation
};

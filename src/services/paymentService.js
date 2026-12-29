const pool = require('../config/database');

const paymentRepository = require('../repositories/paymentRepository');
const orderRepository = require('../repositories/orderRepository');

const {
    normalizePhoneNumber,
    initiateStkPush
} = require('./mpesaService');

const initiatePayment = async (orderId, userId, phoneNumber) => {
    // Validate the phone number before creating a payment record.
    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    const client = await pool.connect();

    let payment;

    try {
        await client.query('BEGIN');

        // Lock the order to prevent simultaneous payment attempts.
        const order = await paymentRepository.findOrderForPayment(
            orderId,
            userId,
            client
        );

        if (!order) {
            const error = new Error('Order not found.');
            error.statusCode = 404;
            throw error;
        }

        if (order.status !== 'pending') {
            const error = new Error(
                'Payment can only be made for pending orders.'
            );
            error.statusCode = 409;
            throw error;
        }

        if (order.payment_status === 'paid') {
            const error = new Error('This order has already been paid.');
            error.statusCode = 409;
            throw error;
        }

        // Never create another prompt while an earlier attempt is pending.
        const existingPayment = await paymentRepository.findPendingPayment(
            orderId,
            client
        );

        if (existingPayment) {
            const error = new Error(
                'A payment request is already pending for this order.'
            );
            error.statusCode = 409;
            error.paymentPending = true;
            error.paymentId = existingPayment.id;
            throw error;
        }

        // Daraja STK Push accepts whole KES amounts.
        const amount = Number(order.total_amount);

        if (!Number.isSafeInteger(amount) || amount <= 0) {
            const error = new Error(
                'The order total must be a positive whole KES amount.'
            );
            error.statusCode = 400;
            throw error;
        }

        // Re-reserve stock if it was released after a failed payment.
        if (!order.stock_reserved) {
            const items = await orderRepository.getItemsForStockReservation(
                orderId,
                client
            );

            if (items.length === 0) {
                const error = new Error(
                    'This order has no products available for payment.'
                );
                error.statusCode = 409;
                throw error;
            }

            // Check all products before reserving any stock.
            for (const item of items) {
                if (!item.is_active) {
                    const error = new Error(
                        `${item.name} is no longer available.`
                    );
                    error.statusCode = 409;
                    throw error;
                }

                if (Number(item.quantity) > Number(item.stock_quantity)) {
                    const error = new Error(
                        `Insufficient stock for ${item.name}. Available: ${item.stock_quantity}`
                    );
                    error.statusCode = 409;
                    throw error;
                }
            }

            // Reserve stock for every product.
            for (const item of items) {
                const updatedProduct = await orderRepository.reduceProductStock(
                    item.product_id,
                    item.quantity,
                    client
                );

                if (!updatedProduct) {
                    const error = new Error(
                        `Unable to reserve stock for ${item.name}.`
                    );
                    error.statusCode = 409;
                    throw error;
                }
            }

            await orderRepository.updateOrderStockReservation(
                orderId,
                true,
                client
            );
        }

        payment = await paymentRepository.createPayment(
            orderId,
            normalizedPhone,
            amount,
            client
        );

        await paymentRepository.updateOrderPaymentStatus(
            orderId,
            'pending',
            client
        );

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }

    /*
     * Contact Safaricom only after the database transaction commits.
     *
     * If the request times out, Safaricom may still have received it.
     * Therefore, do not mark the payment failed here.
     */
    try {
        const stkResponse = await initiateStkPush({
            phoneNumber: normalizedPhone,
            amount: Number(payment.amount),
            accountReference: `ORDER-${orderId}`,
            transactionDesc: `Payment for order ${orderId}`
        });

        const updatedPayment = await paymentRepository.updatePaymentRequest(
            payment.id,
            stkResponse.merchantRequestId,
            stkResponse.checkoutRequestId
        );

        if (!updatedPayment) {
            throw new Error(
                'STK Push was initiated, but the payment record could not be updated.'
            );
        }

        return {
            paymentId: updatedPayment.id,
            orderId: Number(orderId),
            amount: Number(updatedPayment.amount),
            phoneNumber: updatedPayment.phone_number,
            paymentStatus: updatedPayment.status,
            checkoutRequestId: updatedPayment.checkout_request_id,
            customerMessage: stkResponse.customerMessage ||
                'Check your phone and enter your M-Pesa PIN to complete payment.'
        };
    } catch (error) {
        /*
         * Keep the payment pending.
         * A later callback or reconciliation process will determine
         * whether the payment succeeded or failed.
         */
        error.paymentPending = true;
        error.paymentId = payment.id;
        throw error;
    }
};

const getOrderPayments = async (orderId, userId) => {
    return paymentRepository.findPaymentByOrderAndUser(orderId, userId);
};

module.exports = {
    initiatePayment,
    getOrderPayments
};

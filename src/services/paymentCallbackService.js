const pool = require('../config/database');

const paymentRepository = require('../repositories/paymentRepository');
const orderRepository = require('../repositories/orderRepository');

const {
    queryStkPush,
    normalizePhoneNumber
} = require('./mpesaService');

const getCallbackMetadata = (callback) => {
    const items = callback.CallbackMetadata?.Item || [];

    const metadata = {};

    for (const item of items) {
        metadata[item.Name] = item.Value;
    }

    return metadata;
};

const processCallback = async (payload) => {
    const callback = payload?.Body?.stkCallback;

    if (!callback?.CheckoutRequestID) {
        throw new Error('Invalid M-Pesa callback payload.');
    }

    const checkoutRequestId = callback.CheckoutRequestID;

    // Find the payment without holding a database transaction open.
    const payment =
        await paymentRepository.findPaymentByCheckoutRequestId(
            checkoutRequestId
        );

    if (!payment) {
        return {
            processed: false,
            message: 'No matching payment was found.'
        };
    }

    // Repeated callbacks must not process completed payments again.
    if (payment.status !== 'pending') {
        return {
            processed: true,
            message: 'Payment has already been processed.'
        };
    }

    const metadata = getCallbackMetadata(callback);

    /*
     * Save callback evidence, but do not trust it as payment confirmation.
     * A failed or unavailable query leaves the payment pending.
     */
    const savePendingEvidence = async (description) => {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const lockedPayment =
                await paymentRepository.findPaymentForCallback(
                    checkoutRequestId,
                    client
                );

            if (!lockedPayment || lockedPayment.status !== 'pending') {
                await client.query('COMMIT');
                return;
            }

            await paymentRepository.updatePaymentFromCallback(
                lockedPayment.id,
                {
                    status: 'pending',
                    resultCode: Number(callback.ResultCode),
                    resultDescription: description,
                    receiptNumber: null,
                    callbackPayload: payload
                },
                client
            );

            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    };

    let queryResult;

    try {
        queryResult = await queryStkPush(checkoutRequestId);
    } catch (error) {
        await savePendingEvidence(
            `Payment verification is pending: ${error.message}`
        );

        return {
            processed: false,
            pending: true,
            message: 'Payment verification is temporarily unavailable.'
        };
    }

    const queryResultCode = Number(queryResult.resultCode);

    // Callback and STK Query results must agree before processing.
    const callbackResultCode = Number(callback.ResultCode);

    if (
        !Number.isInteger(callbackResultCode) ||
        callbackResultCode !== queryResultCode
    ) {
        await savePendingEvidence(
            'Callback and STK Query results do not match. Manual reconciliation is required.'
        );

        return {
            processed: false,
            pending: true,
            message: 'Payment results require reconciliation.'
        };
    }

    // An incomplete query response is not proof of failure or success.
    if (!Number.isInteger(queryResultCode)) {
        await savePendingEvidence(
            'Safaricom has not provided a final transaction result.'
        );

        return {
            processed: false,
            pending: true,
            message: 'Transaction result is not yet available.'
        };
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const lockedPayment =
            await paymentRepository.findPaymentForCallback(
                checkoutRequestId,
                client
            );

        if (!lockedPayment || lockedPayment.status !== 'pending') {
            await client.query('COMMIT');

            return {
                processed: true,
                message: 'Payment has already been processed.'
            };
        }

        // A non-zero verified STK Query result indicates failure.
        if (queryResultCode !== 0) {
            const failedPayment = await paymentRepository.updatePaymentFromCallback(
                lockedPayment.id,
                {
                    status: 'failed',
                    resultCode: queryResultCode,
                    resultDescription: queryResult.resultDescription,
                    receiptNumber: null,
                    callbackPayload: payload
                },
                client
            );

            if (!failedPayment) {
                throw new Error(
                    'Unable to update the payment record after verification.'
                );
            }

            await paymentRepository.updateOrderPaymentStatus(
                lockedPayment.order_id,
                'failed',
                client
            );

            // Restore reserved stock only once after confirmed payment failure.
            if (lockedPayment.stock_reserved) {
                const items = await orderRepository.getItemsForCancellation(
                    lockedPayment.order_id,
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
                    lockedPayment.order_id,
                    false,
                    client
                );
            }

            await client.query('COMMIT');

            return {
                processed: true,
                paymentStatus: 'failed'
            };
        }

        /*
         * A successful query must also match the callback's transaction
         * amount, customer phone number and receipt number.
         */
        const amount = Number(metadata.Amount);
        const receiptNumber = metadata.MpesaReceiptNumber;
        const callbackPhone = metadata.PhoneNumber;

        let normalizedCallbackPhone;

        try {
            normalizedCallbackPhone =
                normalizePhoneNumber(callbackPhone);
        } catch {
            normalizedCallbackPhone = null;
        }

        const validDetails =
            Number.isSafeInteger(amount) &&
            amount === Number(lockedPayment.amount) &&
            normalizedCallbackPhone === lockedPayment.phone_number &&
            typeof receiptNumber === 'string' &&
            receiptNumber.trim().length > 0;

        if (!validDetails) {
            await paymentRepository.updatePaymentFromCallback(
                lockedPayment.id,
                {
                    status: 'pending',
                    resultCode: 0,
                    resultDescription:
                        'Payment requires further verification: callback details did not match.',
                    receiptNumber: null,
                    callbackPayload: payload
                },
                client
            );

            await client.query('COMMIT');

            return {
                processed: false,
                pending: true,
                message: 'Payment details require further verification.'
            };
        }

        // Do not downgrade an already paid order or pay a cancelled order.
        if (
            lockedPayment.order_payment_status === 'paid' ||
            lockedPayment.order_status === 'cancelled'
        ) {
            await client.query('COMMIT');

            return {
                processed: false,
                pending: true,
                message: 'Order requires payment reconciliation.'
            };
        }

        const successfulPayment = await paymentRepository.updatePaymentFromCallback(
            lockedPayment.id,
            {
                status: 'paid',
                resultCode: 0,
                resultDescription: queryResult.resultDescription,
                receiptNumber: receiptNumber.trim(),
                callbackPayload: payload
            },
            client
        );

        if (!successfulPayment) {
            throw new Error(
                'Unable to mark the verified payment as paid.'
            );
        }

        await paymentRepository.updateOrderPaymentStatus(
            lockedPayment.order_id,
            'paid',
            client
        );

        await client.query('COMMIT');

        return {
            processed: true,
            paymentStatus: 'paid',
            orderId: lockedPayment.order_id
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

module.exports = {
    processCallback
};

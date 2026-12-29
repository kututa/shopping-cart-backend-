
const paymentRepository = require('../repositories/paymentRepository');
const { processCallback } = require('./paymentCallbackService');

// Recheck pending payments that have saved callback evidence.
// The existing callback service performs the actual verification,
// database locking, payment updates and stock restoration.
const reconcilePendingPayments = async () => {
    const pendingPayments =
        await paymentRepository.findPendingPaymentsForReconciliation(20);

    const results = [];

    for (const payment of pendingPayments) {
        try {
            const result = await processCallback(
                payment.callback_payload
            );

            results.push({
                paymentId: payment.id,
                orderId: payment.order_id,
                ...result
            });
        } catch (error) {
            // Keep the payment unresolved if verification fails.
            results.push({
                paymentId: payment.id,
                orderId: payment.order_id,
                processed: false,
                pending: true,
                message: error.message
            });
        }
    }

    return {
        checked: pendingPayments.length,
        results
    };
};

module.exports = {
    reconcilePendingPayments
};

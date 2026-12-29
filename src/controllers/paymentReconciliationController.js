
const {
    reconcilePendingPayments
} = require('../services/paymentReconciliationService');

const runReconciliation = async (req, res, next) => {
    try {
        const result = await reconcilePendingPayments();

        return res.status(200).json({
            success: true,
            message: 'Payment reconciliation completed.',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    runReconciliation
};

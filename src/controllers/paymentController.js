
const paymentService = require('../services/paymentService');

const initiatePayment = async (req, res, next) => {
    try {
        const { orderId } = req.params;
        const { phoneNumber } = req.body;

        if (!phoneNumber) {
            return res.status(400).json({
                success: false,
                message: 'Phone number is required.'
            });
        }

        const payment = await paymentService.initiatePayment(
            orderId,
            req.user.userId,
            phoneNumber
        );

        return res.status(200).json({
            success: true,
            message: 'Payment request initiated successfully.',
            data: payment
        });
    } catch (error) {
        if (error.paymentPending) {
            return res.status(202).json({
                success: true,
                paymentPending: true,
                paymentId: error.paymentId,
                message:
                    'Payment request is pending. Check your payment status before trying again.'
            });
        }

        next(error);
    }
};

const getOrderPayments = async (req, res, next) => {
    try {
        const payments = await paymentService.getOrderPayments(
            req.params.orderId,
            req.user.userId
        );

        return res.status(200).json({
            success: true,
            data: payments
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    initiatePayment,
    getOrderPayments
};

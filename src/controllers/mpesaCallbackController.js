const paymentCallbackService = require('../services/paymentCallbackService');

const handleCallback = async (req, res) => {
    try {
        const result = await paymentCallbackService.processCallback(req.body);

        console.log('M-Pesa callback processed:', {
            processed: result.processed,
            pending: result.pending || false,
            message: result.message || result.paymentStatus
        });

        return res.status(200).json({
            ResultCode: 0,
            ResultDesc: 'Callback received successfully.'
        });
    } catch (error) {
        // Do not log the full callback payload or sensitive information.
        console.error('M-Pesa callback processing error:', error.message);

        return res.status(200).json({
            ResultCode: 0,
            ResultDesc: 'Callback received for processing.'
        });
    }
};

module.exports = {
    handleCallback
};

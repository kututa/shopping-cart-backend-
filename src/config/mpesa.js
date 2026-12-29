const getMpesaConfig = () => {
    const environment = process.env.MPESA_ENV || 'sandbox';

    const baseUrls = {
        sandbox: 'https://sandbox.safaricom.co.ke',
        production: 'https://api.safaricom.co.ke'
    };

    if (!baseUrls[environment]) {
        throw new Error('Invalid M-Pesa environment');
    }

    const requiredVariables = [
        'MPESA_CONSUMER_KEY',
        'MPESA_CONSUMER_SECRET',
        'MPESA_BUSINESS_SHORT_CODE',
        'MPESA_PASSKEY',
        'MPESA_CALLBACK_URL'
    ];

    const missingVariables = requiredVariables.filter(
        (variable) => !process.env[variable]
    );

    if (missingVariables.length > 0) {
        throw new Error(
            `Missing M-Pesa environment variables: ${missingVariables.join(', ')}`
        );
    }

    const transactionType =
        process.env.MPESA_TRANSACTION_TYPE || 'CustomerPayBillOnline';

    const allowedTransactionTypes = [
        'CustomerPayBillOnline',
        'CustomerBuyGoodsOnline'
    ];

    if (!allowedTransactionTypes.includes(transactionType)) {
        throw new Error('Invalid M-Pesa transaction type');
    }

    return {
        environment,
        baseUrl: baseUrls[environment],

        consumerKey: process.env.MPESA_CONSUMER_KEY,
        consumerSecret: process.env.MPESA_CONSUMER_SECRET,

        businessShortCode: process.env.MPESA_BUSINESS_SHORT_CODE,
        passkey: process.env.MPESA_PASSKEY,

        callbackUrl: process.env.MPESA_CALLBACK_URL,

        transactionType,

        partyB:
            process.env.MPESA_PARTY_B ||
            process.env.MPESA_BUSINESS_SHORT_CODE,

        accountReference:
            process.env.MPESA_ACCOUNT_REFERENCE || 'SHOPCART',

        transactionDescription:
            process.env.MPESA_TRANSACTION_DESCRIPTION ||
            'Shopping Cart Payment'
    };
};

module.exports = getMpesaConfig;

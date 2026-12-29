const getMpesaConfig = require('../config/mpesa');

let cachedAccessToken = null;
let tokenExpiresAt = 0;

const getTimestamp = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = part.value;
        }
    }

    return (
        values.year +
        values.month +
        values.day +
        values.hour +
        values.minute +
        values.second
    );
};

const parseResponse = async (response) => {
    const text = await response.text();

    try {
        return JSON.parse(text);
    } catch {
        throw new Error('Invalid response received from Safaricom');
    }
};

// Generate and cache Safaricom OAuth access token.
const getAccessToken = async () => {
    const config = getMpesaConfig();

    if (
        cachedAccessToken &&
        Date.now() < tokenExpiresAt
    ) {
        return cachedAccessToken;
    }

    const credentials = Buffer.from(
        `${config.consumerKey}:${config.consumerSecret}`
    ).toString('base64');

    const url =
        `${config.baseUrl}/oauth/v1/generate` +
        '?grant_type=client_credentials';

    const response = await fetch(url, {
        method: 'GET',
        headers: {
            Authorization: `Basic ${credentials}`,
            Accept: 'application/json'
        },
        signal: AbortSignal.timeout(15000)
    });

    const data = await parseResponse(response);

    if (!response.ok || !data.access_token) {
        throw new Error(
            data.error_description ||
            data.errorMessage ||
            'Unable to generate M-Pesa access token'
        );
    }

    const expiresIn = Number(data.expires_in) || 3600;

    cachedAccessToken = data.access_token;

    // Refresh the token 60 seconds before its expected expiry.
    tokenExpiresAt = Date.now() + Math.max(
        expiresIn - 60,
        0
    ) * 1000;

    return cachedAccessToken;
};

// Convert Kenyan mobile numbers to 254 format.
const normalizePhoneNumber = (phoneNumber) => {
    let phone = String(phoneNumber).replace(/[\s-]/g, '');

    if (phone.startsWith('+')) {
        phone = phone.substring(1);
    }

    if (phone.startsWith('0')) {
        phone = `254${phone.substring(1)}`;
    }

    if (!/^254[17]\d{8}$/.test(phone)) {
        throw new Error(
            'Enter a valid Kenyan Safaricom phone number'
        );
    }

    return phone;
};

// Initiate an M-Pesa Express STK Push.
const initiateStkPush = async ({
    phoneNumber,
    amount,
    accountReference,
    transactionDesc
}) => {
    const config = getMpesaConfig();

    const phone = normalizePhoneNumber(phoneNumber);

    const paymentAmount = Number(amount);

    if (
        !Number.isSafeInteger(paymentAmount) ||
        paymentAmount <= 0
    ) {
        throw new Error(
            'M-Pesa payment amount must be a positive whole number'
        );
    }

    const accessToken = await getAccessToken();

    const timestamp = getTimestamp();

    const password = Buffer.from(
        `${config.businessShortCode}${config.passkey}${timestamp}`
    ).toString('base64');

    const requestBody = {
        BusinessShortCode: config.businessShortCode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: config.transactionType,

        Amount: paymentAmount,

        PartyA: phone,
        PartyB: config.partyB,
        PhoneNumber: phone,

        CallBackURL: config.callbackUrl,

        AccountReference:
            accountReference || config.accountReference,

        TransactionDesc:
            transactionDesc || config.transactionDescription
    };

    const response = await fetch(
        `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify(requestBody),
            signal: AbortSignal.timeout(20000)
        }
    );

    const data = await parseResponse(response);

    if (!response.ok || data.ResponseCode !== '0') {
        throw new Error(
            data.errorMessage ||
            data.ResponseDescription ||
            'Unable to initiate M-Pesa payment'
        );
    }

    return {
        merchantRequestId: data.MerchantRequestID,
        checkoutRequestId: data.CheckoutRequestID,
        responseCode: data.ResponseCode,
        responseDescription: data.ResponseDescription,
        customerMessage: data.CustomerMessage
    };
};

// Query the status of an existing M-Pesa STK Push.
const queryStkPush = async (checkoutRequestId) => {
    if (!checkoutRequestId) {
        throw new Error('Checkout request ID is required.');
    }

    const config = getMpesaConfig();
    const accessToken = await getAccessToken();
    const timestamp = getTimestamp();

    const password = Buffer.from(
        `${config.businessShortCode}${config.passkey}${timestamp}`
    ).toString('base64');

    const requestBody = {
        BusinessShortCode: config.businessShortCode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId
    };

    const response = await fetch(
        `${config.baseUrl}/mpesa/stkpushquery/v1/query`,
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify(requestBody),
            signal: AbortSignal.timeout(20000)
        }
    );

    const data = await parseResponse(response);

    if (!response.ok || data.ResponseCode !== '0') {
        throw new Error(
            data.errorMessage ||
            data.ResponseDescription ||
            'Unable to query M-Pesa transaction.'
        );
    }

    return {
        checkoutRequestId: data.CheckoutRequestID,
        resultCode: data.ResultCode,
        resultDescription: data.ResultDesc
    };
};

module.exports = {
    getAccessToken,
    normalizePhoneNumber,
    initiateStkPush,
    queryStkPush
};

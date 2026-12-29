const express = require('express');

const mpesaCallbackController = require(
    '../controllers/mpesaCallbackController'
);

const router = express.Router();

// Public endpoint: Safaricom calls this server-to-server.
router.post(
    '/',
    mpesaCallbackController.handleCallback
);

module.exports = router;

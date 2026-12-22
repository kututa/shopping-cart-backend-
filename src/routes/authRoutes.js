
const express = require('express');

const authController = require('../controllers/authController');
const validateMiddleware = require('../middleware/validateMiddleware');

const {
    registerValidator,
    loginValidator
} = require('../validators/authValidator');

const router = express.Router();

// POST /api/auth/register
router.post(
    '/register',
    registerValidator,
    validateMiddleware,
    authController.register
);

// POST /api/auth/login
router.post(
    '/login',
    loginValidator,
    validateMiddleware,
    authController.login
);

module.exports = router;

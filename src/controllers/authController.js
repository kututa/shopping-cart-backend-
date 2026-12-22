
const authService = require('../services/authService');

// Register a new user
const register = async (req, res, next) => {
    try {
        const result = await authService.registerUser({
            firstName: req.body.firstName,
            lastName: req.body.lastName,
            email: req.body.email,
            password: req.body.password
        });

        return res.status(201).json({
            success: true,
            message: 'Account registered successfully',
            data: result
        });

    } catch (error) {
        next(error);
    }
};

// Log in an existing user
const login = async (req, res, next) => {
    try {
        const result = await authService.loginUser({
            email: req.body.email,
            password: req.body.password
        });

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: result
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    register,
    login
};

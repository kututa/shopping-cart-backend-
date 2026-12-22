
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const pool = require('../config/database');
const userRepository = require('../repositories/userRepository');

const SALT_ROUNDS = 12;

const generateToken = (user) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured');
    }

    return jwt.sign(
        {
            userId: user.id,
            email: user.email
        },
        process.env.JWT_SECRET,
        {
            expiresIn: process.env.JWT_EXPIRES_IN || '1d'
        }
    );
};

// Register a new user
const registerUser = async (userData) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const existingUser = await userRepository.findUserByEmail(
            userData.email,
            client
        );

        if (existingUser) {
            const error = new Error('Email is already registered');
            error.statusCode = 409;
            throw error;
        }

        const passwordHash = await bcrypt.hash(
            userData.password,
            SALT_ROUNDS
        );

        const user = await userRepository.createUser(
            {
                ...userData,
                passwordHash
            },
            client
        );

        // Automatically create the user's shopping cart
        await client.query(
            'INSERT INTO carts (user_id) VALUES ($1)',
            [user.id]
        );

        await client.query('COMMIT');

        return {
            user,
            token: generateToken(user)
        };

    } catch (error) {
        await client.query('ROLLBACK');

        if (error.code === '23505') {
            error.statusCode = 409;
            error.message = 'Email is already registered';
        }

        throw error;

    } finally {
        client.release();
    }
};

// Log in an existing user
const loginUser = async ({ email, password }) => {
    const user = await userRepository.findUserByEmail(email);

    if (!user) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.password_hash
    );

    if (!passwordMatches) {
        const error = new Error('Invalid email or password');
        error.statusCode = 401;
        throw error;
    }

    return {
        user: {
            id: user.id,
            first_name: user.first_name,
            last_name: user.last_name,
            email: user.email,
            role: user.role
        },
        token: generateToken(user)
    };
};

module.exports = {
    registerUser,
    loginUser
};

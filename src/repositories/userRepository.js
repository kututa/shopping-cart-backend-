
const pool = require('../config/database');

const findUserByEmail = async (email, client = pool) => {
    const result = await client.query(
        'SELECT * FROM users WHERE email = $1',
        [email]
    );

    return result.rows[0] || null;
};

const createUser = async (userData, client = pool) => {
    const { firstName, lastName, email, passwordHash } = userData;

    const result = await client.query(
        `INSERT INTO users (
            first_name,
            last_name,
            email,
            password_hash
        )
        VALUES ($1, $2, $3, $4)
        RETURNING id, first_name, last_name, email, role, created_at`,
        [firstName, lastName, email, passwordHash]
    );

    return result.rows[0];
};

module.exports = {
    findUserByEmail,
    createUser
};

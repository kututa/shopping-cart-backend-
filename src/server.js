
require('dotenv').config();

const app = require('./app');
const pool = require('./config/database');

const PORT = process.env.PORT || 5000;

// Verify database connection before starting server
const startServer = async () => {
    try {
        await pool.query('SELECT 1');

        console.log('PostgreSQL connected successfully');

        app.listen(PORT, () => {
            console.log(`Shopping Cart API running on port ${PORT}`);
        });

    } catch (error) {
        console.error('Database connection failed:', error.message);
        process.exit(1);
    }
};

startServer();

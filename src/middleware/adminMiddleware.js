
const pool = require('../config/database');

const requireAdmin = async (req, res, next) => {
    try {
        const result = await pool.query(
            'SELECT role FROM users WHERE id = $1',
            [req.user.userId]
        );

        if (!result.rows[0]) {
            return res.status(401).json({
                success: false,
                message: 'User account not found'
            });
        }

        if (result.rows[0].role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Administrator access required'
            });
        }

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = requireAdmin;

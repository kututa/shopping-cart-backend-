const express = require("express");

const orderController = require("../controllers/orderController");
const authenticate = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/adminMiddleware");
const validateMiddleware = require("../middleware/validateMiddleware");

const {
  paginationValidator,
  orderIdValidator,
  updateStatusValidator,
} = require("../validators/orderValidator");

const router = express.Router();

// All order routes require authentication
router.use(authenticate);

// POST /api/orders/checkout
router.post("/checkout", orderController.checkout);

// GET /api/orders - Customer order history
router.get(
  "/",
  paginationValidator,
  validateMiddleware,
  orderController.getOrderHistory,
);

// PATCH /api/orders/:id/cancel
router.patch(
  "/:id/cancel",
  orderIdValidator,
  validateMiddleware,
  orderController.cancelOrder,
);

// PATCH /api/orders/:id/status - Admin only
router.patch(
  "/:id/status",
  requireAdmin,
  updateStatusValidator,
  validateMiddleware,
  orderController.updateStatus,
);

// GET /api/orders/:id
router.get(
  "/:id",
  orderIdValidator,
  validateMiddleware,
  orderController.getOrderById,
);

module.exports = router;

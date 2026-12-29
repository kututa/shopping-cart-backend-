-- Track whether an order currently has product stock reserved.

ALTER TABLE orders
ADD COLUMN IF NOT EXISTS stock_reserved BOOLEAN NOT NULL DEFAULT TRUE;

-- Previously cancelled orders have already had their stock restored.
UPDATE orders
SET stock_reserved = FALSE
WHERE status = 'cancelled';

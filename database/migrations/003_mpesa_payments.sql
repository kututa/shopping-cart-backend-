
-- =====================================================
-- SHOPPING CART API
-- MIGRATION 003: M-PESA PAYMENT SUPPORT
-- =====================================================

BEGIN;

-- 1. Add payment status to existing orders
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20)
NOT NULL DEFAULT 'unpaid'
CHECK (
    payment_status IN (
        'unpaid',
        'pending',
        'paid',
        'failed'
    )
);

-- 2. Create payments table
CREATE TABLE IF NOT EXISTS payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    order_id BIGINT NOT NULL,

    phone_number VARCHAR(20) NOT NULL,

    amount NUMERIC(12, 2) NOT NULL
        CHECK (amount > 0),

    payment_method VARCHAR(20) NOT NULL DEFAULT 'mpesa'
        CHECK (payment_method = 'mpesa'),

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'paid',
                'failed'
            )
        ),

    checkout_request_id VARCHAR(150) UNIQUE,

    merchant_request_id VARCHAR(150),

    mpesa_receipt_number VARCHAR(50) UNIQUE,

    result_code INTEGER,

    result_description TEXT,

    callback_payload JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_payments_order
        FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT
);

-- 3. Add indexes for payment lookups
CREATE INDEX IF NOT EXISTS idx_payments_order_id
    ON payments(order_id);

CREATE INDEX IF NOT EXISTS idx_payments_status
    ON payments(status);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
    ON orders(payment_status);

COMMIT;

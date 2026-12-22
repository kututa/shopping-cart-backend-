# Database Documentation

The database schema is defined in SQL migration files under `database/migrations/` for **PostgreSQL**. There is no automated migration runner in the project; scripts must be executed manually in order.

## Migration Files

| File | Status | Purpose |
| --- | --- | --- |
| `database/migrations/001_initial_schema.sql` | Active | Creates `users`, `products`, `carts`, `cart_items`, `orders`, `order_items`, and 6 indexes |
| `database/migrations/002_add_user_roles.sql` | Active | Adds `users.role` (`DEFAULT 'customer'`) and `users_role_check` constraint |
| `database/migrations/002_cart_and_orders.sql` | Empty (0 bytes) | Unused duplicate `002_` file; carts and orders are already in `001_initial_schema.sql` |

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| carts : "has one (UNIQUE user_id)"
    users ||--o{ orders : "places"
    carts ||--o{ cart_items : "contains"
    products ||--o{ cart_items : "referenced by"
    orders ||--o{ order_items : "contains"
    products ||--o{ order_items : "referenced by"

    users {
        bigint id PK
        varchar_100 first_name
        varchar_100 last_name
        varchar_255 email UK
        varchar_255 password_hash
        varchar_20 role
        timestamptz created_at
        timestamptz updated_at
    }

    products {
        bigint id PK
        varchar_150 name
        text description
        numeric_12_2 price
        integer stock_quantity
        text image_url
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    carts {
        bigint id PK
        bigint user_id FK_UK
        timestamptz created_at
        timestamptz updated_at
    }

    cart_items {
        bigint id PK
        bigint cart_id FK
        bigint product_id FK
        integer quantity
        timestamptz created_at
        timestamptz updated_at
    }

    orders {
        bigint id PK
        bigint user_id FK
        numeric_12_2 total_amount
        varchar_30 status
        timestamptz created_at
        timestamptz updated_at
    }

    order_items {
        bigint id PK
        bigint order_id FK
        bigint product_id FK
        integer quantity
        numeric_12_2 unit_price
        timestamptz created_at
    }
```

---

## Tables

### 1. `users`

Stores registered accounts (both customers and administrators). Defined in `001_initial_schema.sql` and extended by `002_add_user_roles.sql`.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `first_name` | `VARCHAR(100)` | NO | — | — |
| `last_name` | `VARCHAR(100)` | NO | — | — |
| `email` | `VARCHAR(255)` | NO | — | `UNIQUE` |
| `password_hash` | `VARCHAR(255)` | NO | — | Stores `bcrypt` hash |
| `role` | `VARCHAR(20)` | NO | `'customer'` | `CHECK (role IN ('customer', 'admin'))` (`users_role_check`) |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Not automatically updated by triggers |

### 2. `products`

Stores the product catalogue. Products are soft-deleted by setting `is_active = FALSE`.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `name` | `VARCHAR(150)` | NO | — | — |
| `description` | `TEXT` | YES | `NULL` | — |
| `price` | `NUMERIC(12, 2)` | NO | — | `CHECK (price >= 0)` |
| `stock_quantity` | `INTEGER` | NO | `0` | `CHECK (stock_quantity >= 0)` |
| `image_url` | `TEXT` | YES | `NULL` | Stores uploaded URL or external URL |
| `is_active` | `BOOLEAN` | NO | `TRUE` | Soft-delete flag |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Updated in app `UPDATE` queries |

### 3. `carts`

Stores one shopping cart per user, created automatically during user registration.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `user_id` | `BIGINT` | NO | — | `UNIQUE`, `FK → users(id) ON DELETE CASCADE` (`fk_carts_user`) |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Not automatically updated by triggers |

### 4. `cart_items`

Stores line items inside a shopping cart. Product pricing is always read live from `products` rather than cached here.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `cart_id` | `BIGINT` | NO | — | `FK → carts(id) ON DELETE CASCADE` (`fk_cart_items_cart`) |
| `product_id` | `BIGINT` | NO | — | `FK → products(id) ON DELETE RESTRICT` (`fk_cart_items_product`) |
| `quantity` | `INTEGER` | NO | `1` | `CHECK (quantity > 0)` |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Updated in app upsert/update queries |
| — | — | — | — | `UNIQUE (cart_id, product_id)` (`uq_cart_product`) |

### 5. `orders`

Stores placed customer orders.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `user_id` | `BIGINT` | NO | — | `FK → users(id) ON DELETE RESTRICT` (`fk_orders_user`) |
| `total_amount` | `NUMERIC(12, 2)` | NO | — | `CHECK (total_amount >= 0)` |
| `status` | `VARCHAR(30)` | NO | `'pending'` | `CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled'))` |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| `updated_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | Updated in app status-update query |

### 6. `order_items`

Stores immutable product snapshots (quantity and unit price at checkout time) for each order.

| Column | Type | Null | Default | Constraints |
| --- | --- | --- | --- | --- |
| `id` | `BIGINT` | NO | Identity (`ALWAYS`) | `PRIMARY KEY` |
| `order_id` | `BIGINT` | NO | — | `FK → orders(id) ON DELETE CASCADE` (`fk_order_items_order`) |
| `product_id` | `BIGINT` | NO | — | `FK → products(id) ON DELETE RESTRICT` (`fk_order_items_product`) |
| `quantity` | `INTEGER` | NO | — | `CHECK (quantity > 0)` |
| `unit_price` | `NUMERIC(12, 2)` | NO | — | `CHECK (unit_price >= 0)` |
| `created_at` | `TIMESTAMPTZ` | NO | `CURRENT_TIMESTAMP` | — |
| — | — | — | — | `UNIQUE (order_id, product_id)` (`uq_order_product`) |

---

## Indexes

Defined in `database/migrations/001_initial_schema.sql`:

| Index | Table & Column |
| --- | --- |
| `idx_cart_items_cart_id` | `cart_items(cart_id)` |
| `idx_cart_items_product_id` | `cart_items(product_id)` |
| `idx_orders_user_id` | `orders(user_id)` |
| `idx_order_items_order_id` | `order_items(order_id)` |
| `idx_order_items_product_id` | `order_items(product_id)` |
| `idx_products_active` | `products(is_active)` |

Unique constraints also implicitly create B-tree indexes on `users(email)`, `carts(user_id)`, `cart_items(cart_id, product_id)`, and `order_items(order_id, product_id)`.

---

## Foreign Key Deletion Rules

- Deleting a `user` **cascades** to `carts` (and therefore `cart_items`), but is **restricted** if any `orders` exist for that user.
- Deleting a `cart` **cascades** to `cart_items`.
- Deleting an `order` **cascades** to `order_items`.
- Deleting a `product` is **restricted** if referenced by `cart_items` or `order_items` — which is why the API uses soft deletion (`is_active = FALSE`) for products.

---

## Data Type Serialization Note (`pg`)

The `node-postgres` (`pg`) driver returns PostgreSQL `BIGINT` (`id`, `user_id`, `cart_id`, `order_id`, `product_id`) and `NUMERIC` (`price`, `total_amount`, `unit_price`, `subtotal`, `non_cancelled_order_value`) values as **strings** in JSON responses to preserve precision (for example `"id": "1"`, `"price": "499.99"`). Aggregate counts in `adminRepository.js` explicitly cast `COUNT(*)::int`, so those return as JSON numbers.

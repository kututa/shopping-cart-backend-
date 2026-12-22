# Business Logic & Workflows

This document describes the core domain rules implemented in `src/services/` and `src/repositories/`.

## 1. User Registration & Cart Provisioning

`authService.registerUser()` (`src/services/authService.js`):
1. Acquires a dedicated transaction client and executes `BEGIN`.
2. Checks `findUserByEmail(email, client)`; throws `409` if already registered.
3. Hashes `password` with `bcrypt` (`SALT_ROUNDS = 12`).
4. Inserts user via `userRepository.createUser(...)` without specifying `role`, receiving the DB default `'customer'` in the `RETURNING` clause.
5. Inserts an empty row into `carts` (`INSERT INTO carts (user_id) VALUES ($1)`).
6. Commits (`COMMIT`). On any error, executes `ROLLBACK` (also maps PostgreSQL `23505` race conflicts to `409`).
7. Signs and returns `{ user, token }`.

---

## 2. Product Catalogue, Search & Filtering

`productRepository.buildProductFilters(filters)` (`src/repositories/productRepository.js`):
- Always applies `is_active = TRUE` so soft-deleted products never appear in public listings.
- Applies optional filters using parameterized SQL placeholders:
  - `search`: `(name ILIKE $n OR COALESCE(description, '') ILIKE $n)` with `%${filters.search}%` (handles `NULL` descriptions and case-insensitivity).
  - `minPrice`: `price >= $n` (inclusive).
  - `maxPrice`: `price <= $n` (inclusive).
  - `inStock === true`: `stock_quantity > 0`.
  - `inStock === false`: `stock_quantity = 0` (avoids misclassifying negative stock as out of stock).
- **Filtering before pagination**: Both `findAllProducts(limit, offset, filters)` and `countAllProducts(filters)` reuse `buildProductFilters(filters)`, run concurrently via `Promise.all()`, and order deterministically by `created_at DESC, id DESC`. `totalItems` and `totalPages` always reflect the filtered dataset.

### Image Uploads
- Handled by `uploadProductImage` (`src/middleware/uploadMiddleware.js`) before `express-validator` so Multer parses `multipart/form-data` text fields into `req.body`.
- On `POST /api/products` and `PUT /api/products/:id`, if `req.file` exists, `productController` builds:
  ```js
  `${req.protocol}://${req.get('host')}/uploads/products/${req.file.filename}`
  ```
  and assigns it to `productData.imageUrl`, which `productRepository` persists to `products.image_url`.

### Soft Deletion
- `DELETE /api/products/:id` sets `is_active = FALSE` and updates `updated_at = CURRENT_TIMESTAMP`. This preserves foreign key references in `cart_items` and `order_items`.

---

## 3. Shopping Cart Operations

`cartService.js` and `cartRepository.js`:
- **Viewing (`getCart`)**: Loads the user's cart, joins `cart_items` with `products` to calculate live subtotals (`p.price * ci.quantity`), and computes `total` in JavaScript with `.toFixed(2)`.
- **Adding (`addItemToCart`)**:
  1. Runs inside a DB transaction.
  2. Locks the product row with `SELECT ... FROM products WHERE id = $1 AND is_active = TRUE FOR UPDATE`.
  3. Sums `existingItem.quantity + quantity`; rejects with `400` if it exceeds `product.stock_quantity`.
  4. Upserts via `INSERT ... ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`.
- **Updating (`updateCartItem`)**: Same transaction + `FOR UPDATE` lock; requires item to already exist in cart (`404` otherwise) and validates `quantity <= stock_quantity`.
- **Removing / Emptying**: Deletes one row (`removeCartItem`, `404` if absent) or all rows for the cart (`emptyCart`).

---

## 4. Transactional Checkout

`orderService.checkout()` (`src/services/orderService.js`) executes atomically in PostgreSQL:

```mermaid
sequenceDiagram
    participant C as Client
    participant S as orderService.checkout
    participant DB as PostgreSQL

    C->>S: POST /api/orders/checkout
    S->>DB: BEGIN
    S->>DB: Find user's cart
    S->>DB: SELECT cart_items JOIN products ORDER BY p.id FOR UPDATE OF p
    alt Cart empty / inactive product / insufficient stock
        S->>DB: ROLLBACK
        S-->>C: 400 Error
    else All items valid
        S->>DB: SELECT COALESCE(SUM(p.price * ci.quantity), 0)::NUMERIC(12, 2)
        S->>DB: INSERT INTO orders (user_id, total_amount)
        loop For each item
            S->>DB: INSERT INTO order_items (order_id, product_id, quantity, unit_price)
            S->>DB: UPDATE products SET stock_quantity = stock_quantity - qty WHERE stock_quantity >= qty
        end
        S->>DB: DELETE FROM cart_items WHERE cart_id = $1
        S->>DB: COMMIT
        S-->>C: 201 Created (order + items)
    end
```

Key integrity guarantees:
- **Deadlock avoidance**: Products are locked in deterministic `ORDER BY p.id` order (`FOR UPDATE OF p`).
- **Authoritative pricing**: Totals and `order_items.unit_price` come strictly from PostgreSQL `products.price` using `NUMERIC(12, 2)` arithmetic — never from client input.
- **Conditional stock decrement**: `reduceProductStock()` includes `is_active = TRUE AND stock_quantity >= $1` in the `WHERE` clause and throws `409` if no row updates.
- **Atomicity**: Cart clearing happens only after all order items and stock updates succeed; any failure triggers `ROLLBACK`.

---

## 5. Order Cancellation & Status Transitions

```mermaid
stateDiagram-v2
    [*] --> pending : Checkout
    pending --> cancelled : Customer cancels (restores stock)
    pending --> processing : Admin updates status
    processing --> shipped : Admin updates status
    shipped --> delivered : Admin updates status
    cancelled --> [*]
    delivered --> [*]
```

### Cancellation (`orderService.cancelOrder`)
- Locks the order row with `FOR UPDATE`.
- Checks ownership via `String(order.user_id) !== String(userId)` (safe for `pg` `BIGINT` strings); returns `404` if missing or owned by another user.
- Only `'pending'` orders can be cancelled (`409` otherwise).
- Queries `order_items` ordered by `product_id`, restores each quantity to `products.stock_quantity`, and updates order status to `'cancelled'` inside one transaction.

### Admin Status Progression (`orderService.updateStatus`)
- Locks the order row with `FOR UPDATE`.
- Enforces strict forward transitions:
  - `pending` → `processing`
  - `processing` → `shipped`
  - `shipped` → `delivered`
- Any other transition (including backwards changes or changing a `'cancelled'` / `'delivered'` order) throws `409`.

---

## 6. Administrator Dashboard & Order Views

`adminService.js` and `adminRepository.js`:
- `getDashboardData()` runs `getDashboardStatistics()` and `getRecentOrders(5)` concurrently with `Promise.all()`.
- `non_cancelled_order_value` sums `orders.total_amount` where `status <> 'cancelled'`, cast to `NUMERIC(14, 2)` with `COALESCE(..., 0)`.
- `total_products` counts active products only (`is_active = TRUE`).
- `total_customers` counts users with `role = 'customer'` only (excludes admins).
- `getAllOrders(page, limit, status)` validates `status` against `['pending', 'processing', 'shipped', 'delivered', 'cancelled']` and fetches rows + total count concurrently via `Promise.all()`.
- `getOrderDetails(orderId)` retrieves the order joined with customer info and attaches its `order_items`.

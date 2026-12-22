# API Documentation

All endpoints are served under `http://localhost:<PORT>` (default `PORT=5000`). API routes are prefixed with `/api`.

## Global Conventions

- **Body size limits**: JSON and URL-encoded bodies limited to `10kb` (`src/app.js`).
- **Rate limiting**: `300` requests per `15` minutes across `/api` (draft-8 standard headers). `/api/health` and `/uploads` are mounted outside the `/api` limiter.
- **CORS**: Allows requests with no `Origin` header (e.g., Postman, `curl`) and origins listed in comma-separated `CORS_ORIGIN`.
- **Static files**: `GET /uploads/*` serves files from `uploads/` (e.g., `GET /uploads/products/<filename>`).
- **Authentication header**: Protected routes require:
  ```http
  Authorization: Bearer <jwt_token>
  ```
- **Standard success envelope**:
  ```json
  {
    "success": true,
    "message": "Optional message",
    "data": {},
    "pagination": {}
  }
  ```
- **Standard pagination object** (used by `GET /api/products`, `GET /api/orders`, `GET /api/admin/orders`):
  ```json
  {
    "currentPage": 1,
    "limit": 10,
    "totalItems": 25,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
  ```
- **Validation error envelope** (`src/middleware/validateMiddleware.js`, HTTP `400`):
  ```json
  {
    "success": false,
    "message": "Validation failed",
    "errors": [
      { "field": "email", "message": "Please provide a valid email address" }
    ]
  }
  ```
- **Application / DB error envelope** (`src/middleware/errorMiddleware.js`):
  ```json
  {
    "success": false,
    "message": "Error message",
    "statusCode": 404
  }
  ```

### Error Code Mapping

| HTTP Status | Source / Cause |
| --- | --- |
| `400` | Validation failures, Multer/upload errors, empty cart checkout, insufficient stock, inactive product, invalid order status filter, empty `PUT /api/products/:id`, PostgreSQL `23514`/`23502`/`22P02` |
| `401` | Missing/invalid/expired JWT, invalid login credentials, user account deleted/not found during admin check |
| `403` | Authenticated user does not have `role = 'admin'` |
| `404` | Unmatched route (`notFoundMiddleware`), missing product/cart/cart item/order |
| `409` | Duplicate email (`23505`), stock reservation conflict, cancelling non-pending order, invalid order status transition, PostgreSQL `23505`/`23503` |
| `429` | Rate limit exceeded (`Too many requests. Please try again later.`) |
| `500` | Unexpected server errors (internal details hidden; message is always `"Internal server error"`) |

---

## Endpoint Summary (21 Endpoints)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health check |
| `POST` | `/api/auth/register` | Public | Register customer account and create cart |
| `POST` | `/api/auth/login` | Public | Authenticate user and receive JWT |
| `GET` | `/api/products` | Public | List active products with search, filters, pagination |
| `GET` | `/api/products/:id` | Public | Get one active product |
| `POST` | `/api/products` | Admin | Create product (optional image upload) |
| `PUT` | `/api/products/:id` | Admin | Update product (optional image replacement) |
| `DELETE` | `/api/products/:id` | Admin | Soft-delete product (`is_active = FALSE`) |
| `GET` | `/api/cart` | Auth | View authenticated user's cart and total |
| `POST` | `/api/cart/items` | Auth | Add product to cart or increment quantity |
| `PUT` | `/api/cart/items/:productId` | Auth | Set cart item quantity |
| `DELETE` | `/api/cart/items/:productId` | Auth | Remove one product from cart |
| `DELETE` | `/api/cart` | Auth | Empty cart |
| `POST` | `/api/orders/checkout` | Auth | Convert cart into order atomically |
| `GET` | `/api/orders` | Auth | Paginated order history for current user |
| `PATCH` | `/api/orders/:id/cancel` | Auth | Cancel own pending order and restore stock |
| `PATCH` | `/api/orders/:id/status` | Admin | Advance order status |
| `GET` | `/api/orders/:id` | Auth | View own order with items |
| `GET` | `/api/admin/dashboard` | Admin | Store-wide stats and 5 most recent orders |
| `GET` | `/api/admin/orders` | Admin | List all orders with pagination and status filter |
| `GET` | `/api/admin/orders/:id` | Admin | View any order with customer info and items |

---

## Health

### `GET /api/health`
- **Auth**: Public
- **Response `200`**:
  ```json
  {
    "success": true,
    "message": "Shopping Cart API is running"
  }
  ```

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Creates a new user with the database default role (`customer`), creates an empty cart in the same transaction, and returns the user + JWT. Any `role` field sent in the body is ignored.

- **Auth**: Public
- **Body (`application/json`)**:
  - `firstName` — required, trimmed, non-empty, max 100 chars
  - `lastName` — required, trimmed, non-empty, max 100 chars
  - `email` — required, trimmed, valid email, normalized (`normalizeEmail()`)
  - `password` — required, string, length 8–72 chars
- **Postman Example**:
  ```json
  {
    "firstName": "Jane",
    "lastName": "Doe",
    "email": "jane@example.com",
    "password": "Password123!"
  }
  ```
- **Response `201`**:
  ```json
  {
    "success": true,
    "message": "Account registered successfully",
    "data": {
      "user": {
        "id": "1",
        "first_name": "Jane",
        "last_name": "Doe",
        "email": "jane@example.com",
        "role": "customer",
        "created_at": "2026-12-22T08:00:00.000Z"
      },
      "token": "<jwt_token>"
    }
  }
  ```
- **Errors**: `400` validation failed, `409` `"Email is already registered"`.

### `POST /api/auth/login`
Verifies email and password against `users.password_hash` and returns user profile (including database `role`) + JWT.

- **Auth**: Public
- **Body (`application/json`)**:
  - `email` — required, trimmed, valid email, normalized
  - `password` — required, non-empty string
- **Response `200`**:
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "user": {
        "id": "1",
        "first_name": "Jane",
        "last_name": "Doe",
        "email": "jane@example.com",
        "role": "customer"
      },
      "token": "<jwt_token>"
    }
  }
  ```
- **Errors**: `400` validation failed, `401` `"Invalid email or password"`.

---

## Products (`/api/products`)

### `GET /api/products`
Returns active products (`is_active = TRUE`) ordered by `created_at DESC, id DESC`. Filtering runs in PostgreSQL **before** `LIMIT`/`OFFSET`.

- **Auth**: Public
- **Query Parameters**:
  - `page` — optional int `>= 1` (default `1`)
  - `limit` — optional int `1..100` (default `10`)
  - `search` — optional string, trimmed, max 150 chars; case-insensitive `ILIKE` match on `name` or `COALESCE(description, '')`
  - `minPrice` — optional float `>= 0` (inclusive `price >= minPrice`)
  - `maxPrice` — optional float `>= 0` (inclusive `price <= maxPrice`, must be `>= minPrice` if `minPrice` is valid)
  - `inStock` — optional `'true'` (`stock_quantity > 0`) or `'false'` (`stock_quantity = 0`)
- **Postman Examples**:
  - `GET http://localhost:5000/api/products`
  - `GET http://localhost:5000/api/products?search=phone&minPrice=100&maxPrice=5000&inStock=true&page=1&limit=10`
- **Response `200`**:
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "1",
        "name": "Wireless Mouse",
        "description": "Ergonomic mouse",
        "price": "29.99",
        "stock_quantity": 25,
        "image_url": "http://localhost:5000/uploads/products/<uuid>.png",
        "is_active": true,
        "created_at": "2026-12-22T08:00:00.000Z",
        "updated_at": "2026-12-22T08:00:00.000Z"
      }
    ],
    "pagination": {
      "currentPage": 1,
      "limit": 10,
      "totalItems": 1,
      "totalPages": 1,
      "hasNextPage": false,
      "hasPreviousPage": false
    }
  }
  ```
- **Errors**: `400` validation failed.

### `GET /api/products/:id`
- **Auth**: Public
- **Path Params**: `id` — int `>= 1`
- **Response `200`**: `{ "success": true, "data": { ...product } }`
- **Errors**: `400` invalid product ID, `404` `"Product not found"` (also returned for soft-deleted products).

### `POST /api/products`
Creates a product. Supports either `application/json` or `multipart/form-data` (for uploading an image).

- **Auth**: Bearer JWT + `admin` role
- **File Field** (`multipart/form-data`, optional): `image` — single file, `image/jpeg` / `image/png` / `image/webp`, max `5 MB`. When provided, `imageUrl` is set to `<protocol>://<host>/uploads/products/<uuid>.<ext>`.
- **Fields**:
  - `name` — required, trimmed, non-empty, max 150 chars
  - `description` — optional (nullable), string
  - `price` — required, float `>= 0`
  - `stockQuantity` — optional, int `>= 0` (default `0` in repository)
  - `imageUrl` — optional (nullable), valid URL (`isURL()`); overridden if `image` file is uploaded
- **Postman Example (`form-data`)**:
  - `name`: `Mechanical Keyboard` (Text)
  - `description`: `Tactile switches` (Text)
  - `price`: `89.99` (Text)
  - `stockQuantity`: `15` (Text)
  - `image`: select `.jpg` / `.png` / `.webp` file (File)
- **Response `201`**: `{ "success": true, "message": "Product created successfully", "data": { ...product } }`
- **Errors**: `400` upload/MIME/size/validation error, `401`, `403`.

### `PUT /api/products/:id`
Updates one or more fields of an active product. Supports `application/json` or `multipart/form-data`.

- **Auth**: Bearer JWT + `admin` role
- **Path Params**: `id` — int `>= 1`
- **File Field** (optional): `image` — same rules as `POST /api/products`.
- **Fields** (all optional; at least one field or file must be sent): `name`, `description`, `price`, `stockQuantity`, `imageUrl`.
- **Response `200`**: `{ "success": true, "message": "Product updated successfully", "data": { ...product } }`
- **Errors**: `400` upload/validation error or `"Provide at least one field to update"`, `401`, `403`, `404` `"Product not found"`.

### `DELETE /api/products/:id`
Soft-deletes an active product by setting `is_active = FALSE`.

- **Auth**: Bearer JWT + `admin` role
- **Path Params**: `id` — int `>= 1`
- **Response `200`**: `{ "success": true, "message": "Product deleted successfully" }`
- **Errors**: `400`, `401`, `403`, `404` `"Product not found"`.

---

## Cart (`/api/cart`)

All cart routes require a valid Bearer JWT (`authenticate`).

### `GET /api/cart`
- **Response `200`**:
  ```json
  {
    "success": true,
    "data": {
      "id": "1",
      "items": [
        {
          "id": "10",
          "product_id": "1",
          "name": "Wireless Mouse",
          "description": "Ergonomic mouse",
          "price": "29.99",
          "quantity": 2,
          "subtotal": "59.98"
        }
      ],
      "total": "59.98"
    }
  }
  ```
- **Errors**: `401`, `404` `"Shopping cart not found"`.

### `POST /api/cart/items`
Adds a product to the cart, or increments its existing quantity via `ON CONFLICT (cart_id, product_id) DO UPDATE`.

- **Body (`application/json`)**:
  - `productId` — required, int `>= 1`
  - `quantity` — required, int `>= 1`
- **Response `201`**: `{ "success": true, "message": "Product added to cart successfully", "data": { ...cart_item_row } }`
- **Errors**: `400` validation or `"Only <stock> units are available"`, `401`, `404` cart not found or `"Product not found or inactive"`.

### `PUT /api/cart/items/:productId`
Sets the exact quantity of a product already in the cart.

- **Path Params**: `productId` — int `>= 1`
- **Body (`application/json`)**: `quantity` — required, int `>= 1`
- **Response `200`**: `{ "success": true, "message": "Cart item updated successfully", "data": { ...cart_item_row } }`
- **Errors**: `400` validation or insufficient stock, `401`, `404` cart/product/cart item not found.

### `DELETE /api/cart/items/:productId`
- **Path Params**: `productId` — int `>= 1`
- **Response `200`**: `{ "success": true, "message": "Product removed from cart successfully" }`
- **Errors**: `400`, `401`, `404` cart or `"Product is not in your cart"`.

### `DELETE /api/cart`
Removes all items from the user's cart.

- **Response `200`**: `{ "success": true, "message": "Shopping cart emptied successfully" }`
- **Errors**: `401`, `404` `"Shopping cart not found"`.

---

## Orders (`/api/orders`)

All order routes require a valid Bearer JWT (`authenticate`).

### `POST /api/orders/checkout`
Converts the authenticated user's cart into an order in a single transaction. No request body is used.

- **Response `201`**:
  ```json
  {
    "success": true,
    "message": "Order placed successfully",
    "data": {
      "id": "5",
      "user_id": "1",
      "total_amount": "59.98",
      "status": "pending",
      "created_at": "2026-12-22T08:00:00.000Z",
      "updated_at": "2026-12-22T08:00:00.000Z",
      "items": [
        {
          "product_id": "1",
          "name": "Wireless Mouse",
          "quantity": 2,
          "unit_price": "29.99",
          "subtotal": "59.98"
        }
      ]
    }
  }
  ```
- **Errors**: `400` empty cart / inactive product / insufficient stock, `401`, `404` cart not found, `409` `"Unable to reserve stock for <name>"`.

### `GET /api/orders`
Paginated order history for the authenticated user (`created_at DESC, id DESC`).

- **Query Params**: `page` (optional int `>= 1`, default `1`), `limit` (optional int `1..100`, default `10`).
- **Response `200`**: `{ "success": true, "data": [ { "id", "total_amount", "status", "created_at", "updated_at" } ], "pagination": { ... } }`
- **Errors**: `400`, `401`.

### `GET /api/orders/:id`
Retrieves one order belonging to the authenticated user, including purchased items.

- **Path Params**: `id` — int `>= 1`
- **Response `200`**: `{ "success": true, "data": { "id", "user_id", "total_amount", "status", "created_at", "updated_at", "items": [ { "id", "product_id", "name", "quantity", "unit_price", "subtotal" } ] } }`
- **Errors**: `400`, `401`, `404` `"Order not found"` (also returned when the order belongs to another user).

### `PATCH /api/orders/:id/cancel`
Cancels an order owned by the authenticated user if its status is `'pending'`, and restores item quantities to `products.stock_quantity`.

- **Path Params**: `id` — int `>= 1`
- **Response `200`**: `{ "success": true, "message": "Order cancelled successfully", "data": { ...order_row } }`
- **Errors**: `400`, `401`, `404` `"Order not found"`, `409` `"Only pending orders can be cancelled"`.

### `PATCH /api/orders/:id/status`
Advances an order's status according to allowed forward transitions.

- **Auth**: Bearer JWT + `admin` role
- **Path Params**: `id` — int `>= 1`
- **Body (`application/json`)**: `status` — required, one of `'processing'`, `'shipped'`, `'delivered'`
- **Allowed Transitions**: `pending → processing`, `processing → shipped`, `shipped → delivered`
- **Response `200`**: `{ "success": true, "message": "Order status updated successfully", "data": { ...order_row } }`
- **Errors**: `400`, `401`, `403`, `404` `"Order not found"`, `409` `"Cannot change order status from <current> to <new>"`.

---

## Admin (`/api/admin`)

Every route under `/api/admin` is protected by `router.use(authenticate, requireAdmin)`.

### `GET /api/admin/dashboard`
Returns aggregate statistics (active products, customer count, total orders, counts per status, non-cancelled order value) and the 5 most recent orders joined with customer info.

- **Response `200`**:
  ```json
  {
    "success": true,
    "data": {
      "statistics": {
        "total_products": 12,
        "total_customers": 5,
        "total_orders": 8,
        "pending_orders": 2,
        "processing_orders": 1,
        "shipped_orders": 2,
        "delivered_orders": 2,
        "cancelled_orders": 1,
        "non_cancelled_order_value": "1499.50"
      },
      "recentOrders": [
        {
          "id": "8",
          "user_id": "2",
          "total_amount": "100.00",
          "status": "pending",
          "created_at": "2026-12-22T00:00:00.000Z",
          "first_name": "Jane",
          "last_name": "Doe",
          "email": "jane@example.com"
        }
      ]
    }
  }
  ```
- **Errors**: `401`, `403`.

### `GET /api/admin/orders`
Lists orders from all customers with pagination and optional status filter.

- **Query Params**:
  - `page` — optional int `>= 1` (default `1`)
  - `limit` — optional int `1..100` (default `10`)
  - `status` — optional string, validated in `adminService.js` against `pending`, `processing`, `shipped`, `delivered`, `cancelled`
- **Postman Example**: `GET http://localhost:5000/api/admin/orders?status=pending&page=1&limit=10`
- **Response `200`**: `{ "success": true, "data": [ { "id", "user_id", "total_amount", "status", "created_at", "updated_at", "first_name", "last_name", "email" } ], "pagination": { ... } }`
- **Errors**: `400` invalid pagination or `"Invalid order status filter"`, `401`, `403`.

### `GET /api/admin/orders/:id`
Retrieves any order with customer details and purchased items.

- **Path Params**: `id` — int `>= 1`
- **Response `200`**: `{ "success": true, "data": { "id", "user_id", "total_amount", "status", "created_at", "updated_at", "first_name", "last_name", "email", "items": [ { "id", "product_id", "name", "quantity", "unit_price", "subtotal" } ] } }`
- **Errors**: `400`, `401`, `403`, `404` `"Order not found"`.

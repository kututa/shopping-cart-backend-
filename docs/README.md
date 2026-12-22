# Shopping Cart API Documentation

Comprehensive documentation derived directly from the existing source code of `shopping-cart-api`.

## Documentation Index

| Document | Contents |
| --- | --- |
| [README.md](./README.md) | Project overview, features, architecture, technology stack, and project structure |
| [database.md](./database.md) | PostgreSQL schema, ER diagram, columns, constraints, indexes, and migrations |
| [api.md](./api.md) | All 21 HTTP endpoints, validation rules, responses, error codes, and Postman examples |
| [auth-and-security.md](./auth-and-security.md) | JWT auth, password hashing, RBAC permission matrix, and security controls |
| [business-logic.md](./business-logic.md) | Core workflows, transactions, row locking, and order status state machine |
| [setup-and-testing.md](./setup-and-testing.md) | Local setup, environment variables, migrations, and testing guide |
| [issues-and-gaps.md](./issues-and-gaps.md) | Incomplete features, inconsistencies, and potential issues identified in code |

---

## 1. Project Overview

**`shopping-cart-api`** (`package.json` version `1.0.0`, CommonJS) is a RESTful e-commerce backend built with **Node.js**, **Express 5**, and **PostgreSQL**. It provides customer authentication, a searchable and filterable product catalogue with image uploads, persistent shopping carts, transactional order checkout/cancellation, and administrator-only dashboard and order-management endpoints.

### Implemented Features

- **Health check**: `GET /api/health` confirms the API process is running.
- **Authentication**: User registration (with automatic shopping cart creation in one DB transaction) and login returning a signed JWT.
- **Role-based access control (RBAC)**: Two database roles (`customer`, `admin`). Public registration always receives the DB default `customer` role; admin access is verified live against PostgreSQL on every admin request.
- **Product catalogue**: Public paginated listing with case-insensitive search (name & description), price range filters, and stock availability filter; single-product lookup; admin-only creation, editing, soft deletion, and optional image upload (`JPEG`, `PNG`, `WebP`, up to 5 MB).
- **Shopping cart**: Authenticated persistent cart per user with add (upsert/increment), update quantity, remove item, and empty cart operations, guarded by row-level product locks.
- **Orders**: Transactional checkout with `FOR UPDATE` locking and PostgreSQL `NUMERIC` arithmetic, paginated customer order history, order detail view, customer cancellation (pending orders only, restoring stock), and admin status progression (`pending` → `processing` → `shipped` → `delivered`).
- **Admin dashboard & orders**: Store-wide counts/metrics, five most recent orders, paginated/status-filtered order list across all customers, and full order detail view with customer metadata and items.
- **Static media serving**: Uploaded product images served from `/uploads`.

### Architecture

The application follows a **layered MVC / Repository architecture** with strict separation of concerns:

```mermaid
flowchart LR
    Client["Client / Postman"] --> App["src/app.js (Express App)"]
    App --> Static["/uploads (express.static)"]
    App --> Health["/api/health"]
    App --> Limiter["express-rate-limit (/api)"]
    Limiter --> Routes["src/routes/*"]
    Routes --> AuthMW["authMiddleware / adminMiddleware"]
    Routes --> UploadMW["uploadMiddleware (Multer)"]
    Routes --> Val["src/validators/* + validateMiddleware"]
    Val --> Ctrl["src/controllers/*"]
    Ctrl --> Svc["src/services/*"]
    Svc --> Repo["src/repositories/*"]
    Repo --> DB[("PostgreSQL (pg Pool)")]
    App --> Err["notFoundMiddleware / errorMiddleware"]
```

| Layer | Responsibility |
| --- | --- |
| **Routes** (`src/routes/`) | Bind HTTP paths to auth, admin, upload, validation, and controller middleware |
| **Middleware** (`src/middleware/`) | JWT verification, live DB admin check, Multer upload handling, validation result formatting, 404 forwarding, and centralized error handling |
| **Validators** (`src/validators/`) | `express-validator` rules and sanitization (`trim`, `normalizeEmail`, `toInt`, `toFloat`) |
| **Controllers** (`src/controllers/`) | Extract request parameters/body/file, call services, format HTTP JSON responses, pass errors to `next(error)` |
| **Services** (`src/services/`) | Business rules, transactions (`BEGIN`/`COMMIT`/`ROLLBACK`), status transitions, error status codes |
| **Repositories** (`src/repositories/`) | Parameterized SQL queries using `pg` pool or transaction `client` |
| **Config & Utils** (`src/config/`, `src/utils/`) | PostgreSQL pool configuration and `ApiError` class |

---

## 2. Technology Stack

Source: `package.json`

### Runtime Dependencies

| Package | Version | Purpose |
| --- | --- | --- |
| `express` | `^5.3.0` | HTTP web framework and static file serving |
| `pg` | `^8.23.1` | PostgreSQL client and connection pool (`Pool`) |
| `bcrypt` | `^6.0.0` | Password hashing (`SALT_ROUNDS = 12`) and comparison |
| `jsonwebtoken` | `^9.0.3` | Signing and verifying JWT bearer tokens |
| `express-validator` | `^7.3.2` | Request body, query, and URL param validation/sanitization |
| `multer` | `^2.5.0` | `multipart/form-data` single-image upload handling |
| `cors` | `^2.8.6` | Cross-origin resource sharing policy |
| `helmet` | `^9.0.0` | HTTP security headers |
| `express-rate-limit` | `^8.7.6` | Request throttling on `/api` |
| `dotenv` | `^18.0.10` | Loading `.env` configuration into `process.env` |

### Development Dependencies

| Package | Version | Purpose |
| --- | --- | --- |
| `nodemon` | `^3.1.14` | Auto-restarting dev server (`npm run dev`) |
| `jest` | `^30.5.2` | Installed test runner (no test files or `test` script yet) |
| `supertest` | `^7.3.2` | Installed HTTP assertion library (no test files yet) |

### Platform & Storage

- **Language / Module System**: JavaScript (Node.js, CommonJS — `"type": "commonjs"`).
- **Database**: PostgreSQL (uses `GENERATED ALWAYS AS IDENTITY`, `TIMESTAMPTZ`, `NUMERIC(12, 2)`, `ILIKE`, `FOR UPDATE`).
- **File Storage**: Local disk directory `uploads/products/`.

---

## 3. Project Structure

```text
shopping-cart-api/
├── .env                              # Local environment variables (not templated in .env.example)
├── .env.example                      # Empty placeholder (0 bytes)
├── .gitignore                        # Ignores uploads/products/* except .gitkeep
├── package.json                      # Dependencies and start/dev scripts
├── package-lock.json                 # Locked npm dependency tree
├── README.md                         # Minimal title-only readme
├── database/
│   └── migrations/
│       ├── 001_initial_schema.sql    # Core tables (users, products, carts, cart_items, orders, order_items) and indexes
│       ├── 002_add_user_roles.sql    # Adds users.role column and CHECK constraint ('customer', 'admin')
│       └── 002_cart_and_orders.sql   # Empty placeholder (0 bytes)
├── src/
│   ├── server.js                     # Entry point: checks DB connection (SELECT 1) then calls app.listen()
│   ├── app.js                        # Express app setup, static /uploads, helmet, cors, rate limit, routes, error handlers
│   ├── config/
│   │   └── database.js               # pg Pool setup (max: 10, idle: 30s, connect timeout: 5s)
│   ├── controllers/
│   │   ├── adminController.js        # Dashboard stats, all orders, order details
│   │   ├── authController.js         # Register, login
│   │   ├── cartController.js         # Get cart, add/update/remove item, empty cart
│   │   ├── orderController.js        # Checkout, history, get by id, cancel, update status
│   │   └── productController.js      # List/filter, get by id, create/update (with image), delete
│   ├── middleware/
│   │   ├── adminMiddleware.js        # Queries users.role from PostgreSQL; requires 'admin'
│   │   ├── authMiddleware.js         # Parses Bearer token, verifies JWT, populates req.user
│   │   ├── errorMiddleware.js        # Handles PG codes (23505, 23503, 23514, 23502, 22P02) & hides 5xx details
│   │   ├── notFoundMiddleware.js     # Forwards ApiError(404) for unmatched routes
│   │   ├── uploadMiddleware.js       # Multer disk storage, MIME filter, 5 MB limit, UUID filenames
│   │   └── validateMiddleware.js     # Returns 400 with mapped express-validator errors
│   ├── repositories/
│   │   ├── adminRepository.js        # Dashboard aggregates, recent/all/filtered orders, order items
│   │   ├── cartRepository.js         # Cart lookup, items join, FOR UPDATE product lock, upsert/update/delete
│   │   ├── orderRepository.js        # Checkout lock/total/insert/stock update, history, cancellation, status update
│   │   ├── productRepository.js      # Reusable buildProductFilters(), paginated list/count, CRUD + soft delete
│   │   └── userRepository.js         # findUserByEmail(), createUser() (returning role)
│   ├── routes/
│   │   ├── index.js                  # Mounts /auth, /products, /cart, /orders, /admin
│   │   ├── adminRoutes.js            # All routes guarded by authenticate + requireAdmin
│   │   ├── authRoutes.js             # /register, /login
│   │   ├── cartRoutes.js             # All routes guarded by authenticate
│   │   ├── orderRoutes.js            # All routes guarded by authenticate; status patch adds requireAdmin
│   │   └── productRoutes.js          # Public GETs; admin + Multer POST/PUT; admin DELETE
│   ├── services/
│   │   ├── adminService.js           # Concurrent dashboard fetch, validated order list, order details
│   │   ├── authService.js            # Registration transaction (+ cart creation), login, JWT generation
│   │   ├── cartService.js            # Transactional cart add/update with stock checks, get/remove/empty
│   │   ├── orderService.js           # Transactional checkout, history, detail, cancel, status transitions
│   │   └── productService.js         # Paginated/filtered listing, CRUD wrappers with 404 checks
│   ├── utils/
│   │   ├── ApiError.js               # Operational error class (used by notFoundMiddleware)
│   │   └── asyncHandler.js           # Empty placeholder (0 bytes)
│   └── validators/
│       ├── authValidator.js          # registerValidator, loginValidator
│       ├── cartValidator.js          # productIdValidator, addCartItemValidator, updateCartItemValidator
│       ├── orderValidator.js         # paginationValidator, orderIdValidator, updateStatusValidator
│       └── productValidator.js       # paginationValidator, productFiltersValidator, create/update/id validators
├── tests/
│   ├── helpers/                      # Empty directory
│   └── integration/                  # Empty directory
└── uploads/
    └── products/
        └── .gitkeep                  # Placeholder preserving directory in Git (uploaded images ignored)
```

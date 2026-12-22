# Incomplete Features, Inconsistencies & Potential Issues

The following findings are based strictly on inspecting the existing source code. No application files were modified during documentation.

## 1. Incomplete Features / Empty Placeholders

| Location | Observation |
| --- | --- |
| `tests/helpers/`, `tests/integration/`, `package.json` | `jest` and `supertest` are installed, but there are zero test files and no `"test"` script in `package.json`. |
| `.env.example` | Empty file (0 bytes); new developers have no template of required environment variables. |
| `README.md` | Contains only `# shopping-cart-backend-`. |
| `src/utils/asyncHandler.js` | Empty file (0 bytes); unused because controllers wrap handlers in `try/catch`. |
| `database/migrations/002_cart_and_orders.sql` | Empty file (0 bytes) sharing the `002_` prefix with `002_add_user_roles.sql`. |
| `database/migrations/` | No automated migration runner or seed script; SQL files must be run manually via `psql` or similar tools. |
| Account management | No endpoints for current user profile (`/me`), password change/reset, email verification, token refresh/logout, or managing user roles via API. |
| Product images lifecycle | No cleanup of old disk files in `uploads/products/` when a product's image is replaced (`PUT`) or soft-deleted (`DELETE`), or when validation/DB creation fails after `uploadProductImage` writes the file. |

---

## 2. Security & Configuration Risks

| Severity | Location | Issue |
| --- | --- | --- |
| High | `.gitignore` | `.gitignore` only contains `uploads/products/*` and `!uploads/products/.gitkeep`. It does **not** ignore `.env` or `node_modules/`. |
| Medium | `src/middleware/uploadMiddleware.js` | Validates only `file.mimetype` (client-supplied HTTP header) without inspecting file magic bytes/contents. |
| Medium | `src/app.js` | `/uploads` static middleware is mounted **before** `helmet()` and `apiLimiter`, so static file responses omit security headers (e.g., `X-Content-Type-Options: nosniff`) and bypass rate limiting. |
| Medium | `src/routes/authRoutes.js` | Login and registration rely only on the global `/api` limiter (`300` requests / `15` min) with no stricter auth-specific rate limit. |
| Low | `src/controllers/productController.js` | Builds absolute `imageUrl` from `${req.protocol}://${req.get('host')}`; behind a reverse proxy without `app.set('trust proxy', ...)`, generated URLs may use `http://` instead of `https://`, and changing host/port breaks stored URLs. |
| Low | `src/middleware/errorMiddleware.js` | Unconditionally logs full error objects (including stack traces for expected `4xx` errors) with `console.error(error)`. |

---

## 3. Code & API Inconsistencies

1. **Error response format mismatch**:
   - `validateMiddleware.js` returns `{ success: false, message: "Validation failed", errors: [...] }` (no `statusCode`).
   - `errorMiddleware.js` returns `{ success: false, message, statusCode }` (plus `errors` only when attached).
2. **`ApiError` usage**:
   - `src/utils/ApiError.js` is used only in `notFoundMiddleware.js`. All five services duplicate `createError()` or manually assign `error.statusCode`.
3. **CORS rejection status code**:
   - In `src/app.js`, disallowed origins call `callback(new Error('Origin not allowed by CORS'))` without a `statusCode`, so `errorMiddleware.js` returns `500 Internal server error` instead of `403`.
4. **`GET /api/admin/orders` status validation**:
   - `status` query param is checked inside `adminService.getAllOrders()` rather than via `express-validator` in `adminRoutes.js`, so invalid status responses use `errorMiddleware` format instead of `validateMiddleware` format (and are not trimmed/lowercased).
5. **No-op `PUT /api/products/:id` with unknown fields**:
   - `productController.updateProduct()` checks `Object.keys(productData).length === 0`. Sending `{ "unknown": "value" }` passes that check, and `productRepository.updateProduct()` ignores unknown keys via `columnMap`, updating only `updated_at` and returning `200`.
6. **Cart visibility for deactivated products & missing fields**:
   - `cartRepository.getCartItems()` does not filter `p.is_active = TRUE` and omits `p.image_url` and `p.stock_quantity`. Deactivated products stay visible in the cart until checkout rejects them.
7. **Order item payloads omit `image_url`**:
   - Neither `orderRepository.findOrderItems()` nor `adminRepository.findAdminOrderItems()` returns `p.image_url`.
8. **Duplicate SQL query helper**:
   - `adminRepository.findAdminOrderItems()` duplicates `orderRepository.findOrderItems()`.
9. **Mixed filenames in `uploads/products/`**:
   - Pre-existing images use plain/descriptive filenames (e.g., `2.jpg`, `4.jpg`, `usb-wired-keyboard-and-mouse-set-black-kb216-ms116-dell-original-imahmjmnd5zhb4qs.png`), whereas new uploads from `uploadMiddleware.js` use UUID filenames.
10. **Inconsistent `updated_at` maintenance**:
    - No PostgreSQL `BEFORE UPDATE` trigger maintains `updated_at`. Application code updates it on `products`, `cart_items`, and `orders`, but not on `users` or `carts`.
11. **`productRepository.js` `ILIKE` wildcards**:
    - `filters.search` is safely parameterized (no SQL injection), but literal `%` and `_` characters in user search input act as SQL `ILIKE` wildcards.
12. **`authValidator.js` `normalizeEmail()`**:
    - `express-validator`'s `normalizeEmail()` alters Gmail addresses (e.g., stripping dots/plus aliases), which may surprise users if they inspect stored emails.
13. **Duplicate `dotenv.config()` & missing `DB_PORT` fallback**:
    - Both `src/server.js` and `src/config/database.js` call `require('dotenv').config()`. If `DB_PORT` is unset, `Number(process.env.DB_PORT)` evaluates to `NaN`.
14. **Pre-existing non-app hook files**:
    - `.github/modernize/.runtime/agent-hooks/` contains tooling scripts unrelated to the Express API.

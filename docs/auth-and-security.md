# Authentication & Authorization

## Password Hashing

- Implemented in `src/services/authService.js` using `bcrypt` with `SALT_ROUNDS = 12`.
- Registration validates password length between `8` and `72` characters (matching `bcrypt`'s 72-byte input ceiling).
- Passwords are stored exclusively in `users.password_hash`; repository `createUser()` never returns `password_hash`.
- Login compares plaintext input against `users.password_hash` via `bcrypt.compare()`.

---

## JWT Implementation

- **Library**: `jsonwebtoken` (`^9.0.3`).
- **Signing** (`generateToken()` in `src/services/authService.js`):
  - Secret: `process.env.JWT_SECRET` (throws if unconfigured).
  - Expiration: `process.env.JWT_EXPIRES_IN || '1d'`.
  - Payload:
    ```json
    {
      "userId": "1",
      "email": "user@example.com"
    }
    ```
  - **By design, `role` is NOT stored in the JWT.** Role checks always read the authoritative value from PostgreSQL.
- **Verification** (`src/middleware/authMiddleware.js`):
  - Expects `Authorization: Bearer <token>`.
  - Missing header, non-`Bearer ` scheme, empty token, invalid signature, or expired token all return `401`.
  - On success, sets:
    ```js
    req.user = {
        userId: decoded.userId,
        email: decoded.email
    };
    ```

---

## Roles & Authorization

Database constraint (`database/migrations/002_add_user_roles.sql`):

```sql
CHECK (role IN ('customer', 'admin'))
```

- **Registration safety**: `userRepository.createUser()` only inserts `(first_name, last_name, email, password_hash)`. Public callers cannot supply `role`, so every newly registered user receives the PostgreSQL default `'customer'`.
- **Login response**: `authService.loginUser()` includes `role: user.role` in `data.user` so clients know the user's current role.
- **Administrator middleware** (`src/middleware/adminMiddleware.js`):
  - Runs **after** `authenticate`.
  - Queries `SELECT role FROM users WHERE id = $1` with `req.user.userId`.
  - Returns `401` (`"User account not found"`) if the row does not exist.
  - Returns `403` (`"Administrator access required"`) if `role !== 'admin'`.
  - Because the role is fetched live from PostgreSQL, promoting or demoting a user takes effect immediately without requiring token re-issuance.

---

## Access Permission Matrix

| Resource / Endpoint | Public | `customer` | `admin` |
| --- | :---: | :---: | :---: |
| `GET /api/health` | Allow | Allow | Allow |
| `GET /uploads/*` | Allow | Allow | Allow |
| `POST /api/auth/register` | Allow | Allow | Allow |
| `POST /api/auth/login` | Allow | Allow | Allow |
| `GET /api/products` | Allow | Allow | Allow |
| `GET /api/products/:id` | Allow | Allow | Allow |
| `POST /api/products` | 401 | 403 | Allow |
| `PUT /api/products/:id` | 401 | 403 | Allow |
| `DELETE /api/products/:id` | 401 | 403 | Allow |
| `GET /api/cart` | 401 | Own cart | Own cart |
| `POST /api/cart/items` | 401 | Own cart | Own cart |
| `PUT /api/cart/items/:productId` | 401 | Own cart | Own cart |
| `DELETE /api/cart/items/:productId` | 401 | Own cart | Own cart |
| `DELETE /api/cart` | 401 | Own cart | Own cart |
| `POST /api/orders/checkout` | 401 | Own cart | Own cart |
| `GET /api/orders` | 401 | Own orders | Own orders |
| `GET /api/orders/:id` | 401 | Own order (404 otherwise) | Own order (404 otherwise) |
| `PATCH /api/orders/:id/cancel` | 401 | Own pending order | Own pending order |
| `PATCH /api/orders/:id/status` | 401 | 403 | Allow |
| `GET /api/admin/dashboard` | 401 | 403 | Allow |
| `GET /api/admin/orders` | 401 | 403 | Allow |
| `GET /api/admin/orders/:id` | 401 | 403 | Allow |

---

## Security Controls in Place

- **Parameterized SQL**: Every repository query passes user input via `$1`, `$2`, ... placeholders to prevent SQL injection.
- **Security headers**: `helmet()` applied to API routes (after `/uploads`).
- **CORS allowlist**: Configured via `CORS_ORIGIN` (comma-separated); requests without `Origin` header are allowed.
- **Rate limiting**: `300` requests per `15` minutes across `/api` via `express-rate-limit`.
- **Body size limits**: `10kb` limit on JSON and URL-encoded bodies.
- **Upload restrictions**: Multer accepts at most `1` file per request, `5 MB` max, `image/jpeg` / `image/png` / `image/webp` MIME types, and renames files with `crypto.randomUUID()`.
- **Error masking**: `errorMiddleware.js` maps common PostgreSQL error codes and replaces all `>= 500` errors with generic `"Internal server error"`.

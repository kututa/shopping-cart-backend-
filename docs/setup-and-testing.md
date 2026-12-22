# Setup & Testing Guide

## Setup Guide

### Prerequisites

- **Node.js** (LTS recommended; compatible with Express 5 and `bcrypt` 6)
- **npm**
- **PostgreSQL**

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root (note: `.env.example` is currently empty). The variables below are derived directly from `src/server.js`, `src/config/database.js`, `src/app.js`, `src/services/authService.js`, and `src/middleware/authMiddleware.js`:

| Variable | Required | Default | Used In | Description |
| --- | :---: | --- | --- | --- |
| `PORT` | No | `5000` | `src/server.js` | HTTP server port |
| `DB_HOST` | Yes | — | `src/config/database.js` | PostgreSQL hostname |
| `DB_PORT` | Yes | — | `src/config/database.js` | PostgreSQL port (parsed with `Number()`) |
| `DB_NAME` | Yes | — | `src/config/database.js` | PostgreSQL database name |
| `DB_USER` | Yes | — | `src/config/database.js` | PostgreSQL username |
| `DB_PASSWORD` | Yes | — | `src/config/database.js` | PostgreSQL password |
| `JWT_SECRET` | Yes | — | `authService.js`, `authMiddleware.js` | Secret key used to sign/verify JWTs |
| `JWT_EXPIRES_IN` | No | `'1d'` | `src/services/authService.js` | JWT lifetime (e.g. `1d`, `12h`) |
| `CORS_ORIGIN` | No | `''` | `src/app.js` | Comma-separated allowed browser origins |

Example `.env`:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=shopping_cart_db
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
CORS_ORIGIN=http://localhost:5173
```

### 3. Set Up PostgreSQL Schema

Create your database, then execute the active SQL migration files **in order** (skip `002_cart_and_orders.sql`, which is empty):

```bash
psql -U postgres -d shopping_cart_db -f database/migrations/001_initial_schema.sql
psql -U postgres -d shopping_cart_db -f database/migrations/002_add_user_roles.sql
```

### 4. Promote an Administrator Account (Optional)

There is no endpoint to register an admin user directly. Register normally via `POST /api/auth/register`, then update the user's role in PostgreSQL:

```sql
UPDATE users
SET role = 'admin'
WHERE email = 'admin@example.com';
```

Because `adminMiddleware.js` queries `users.role` live from PostgreSQL, the change takes effect immediately on the user's existing JWT.

### 5. Run the Server

- **Development (auto-reload via `nodemon`)**:
  ```bash
  npm run dev
  ```
- **Production / standard start**:
  ```bash
  npm start
  ```

On startup, `src/server.js` runs `SELECT 1` against PostgreSQL before listening on `PORT`. If the connection fails, the process logs the error and exits with code `1`.

Verify the server is running:

```http
GET http://localhost:5000/api/health
```

---

## Testing Guide

### Current Automated Test Status

- `jest` (`^30.5.2`) and `supertest` (`^7.3.2`) are installed in `devDependencies`.
- **No automated test files currently exist**: `tests/helpers/` and `tests/integration/` are empty directories.
- **No `test` script is defined** in `package.json`. Running `npx jest --runInBand` exits with code `1` (`No tests found`).

### Syntax Verification

Run Node's built-in syntax checker against source files:

```bash
node --check src/app.js
node --check src/server.js
node --check src/config/database.js
```

In PowerShell, check all `.js` files under `src/`:

```powershell
Get-ChildItem -Path src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

### Running Jest Once Tests Are Added

```bash
npx jest --runInBand
```

### Manual Verification Checklist (Postman)

1. **Health**: `GET /api/health` → `200`.
2. **Auth**:
   - `POST /api/auth/register` (confirm `role: "customer"` even if `role: "admin"` is passed in body).
   - `POST /api/auth/login` (copy `data.token` into Bearer Auth for subsequent requests; confirm `data.user.role` matches DB).
3. **Products (Public)**:
   - `GET /api/products` (unfiltered pagination).
   - `GET /api/products?search=<term>` (case-insensitive name/description, including products with `NULL` descriptions).
   - `GET /api/products?minPrice=100&maxPrice=5000` (boundary prices included).
   - `GET /api/products?inStock=true` and `inStock=false`.
   - Invalid params (`minPrice=-1`, `minPrice=500&maxPrice=100`, `inStock=yes`, `search` > 150 chars) → `400`.
4. **Products (Admin)**:
   - `POST /api/products` with `form-data` + `image` (`.jpg`/`.png`/`.webp`) → `201`; open returned `image_url` in browser/Postman.
   - Invalid MIME type or file `> 5 MB` → `400`.
   - `PUT /api/products/:id` with replacement image only → `200`; empty body/no file → `400`.
   - `DELETE /api/products/:id` → `200`; confirm excluded from `GET /api/products` and `GET /api/products/:id` returns `404`.
5. **Cart & Orders (Customer)**:
   - `POST /api/cart/items` (add and re-add to verify increment + stock limit).
   - `PUT /api/cart/items/:productId`, `GET /api/cart`, `DELETE /api/cart/items/:productId`, `DELETE /api/cart`.
   - `POST /api/orders/checkout` → `201` (verify stock decremented and cart emptied).
   - `GET /api/orders` and `GET /api/orders/:id`.
   - `PATCH /api/orders/:id/cancel` on `pending` order → `200` (stock restored); retry → `409`.
6. **Admin Endpoints**:
   - Call with customer JWT → `403`; without token → `401`.
   - `GET /api/admin/dashboard` → `200` with stats and up to 5 recent orders.
   - `GET /api/admin/orders?status=pending&page=1&limit=10` → `200`; invalid `status` → `400`.
   - `GET /api/admin/orders/:id` → `200` with customer details and `items`.
   - `PATCH /api/orders/:id/status` progressing `processing` → `shipped` → `delivered`; test invalid transition → `409`.

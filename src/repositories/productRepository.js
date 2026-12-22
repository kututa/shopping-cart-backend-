
const pool = require("../config/database");

// Build safe, parameterized filters for active products.
const buildProductFilters = (filters = {}) => {
  const conditions = ["is_active = TRUE"];
  const values = [];

  if (filters.search) {
    values.push(`%${filters.search}%`);

    conditions.push(
      `(name ILIKE $${values.length}
        OR COALESCE(description, '') ILIKE $${values.length})`,
    );
  }

  if (filters.minPrice !== undefined) {
    values.push(filters.minPrice);
    conditions.push(`price >= $${values.length}`);
  }

  if (filters.maxPrice !== undefined) {
    values.push(filters.maxPrice);
    conditions.push(`price <= $${values.length}`);
  }

  if (filters.inStock === true) {
    conditions.push("stock_quantity > 0");
  }

  if (filters.inStock === false) {
    conditions.push("stock_quantity = 0");
  }

  return {
    whereClause: conditions.join(" AND "),
    values,
  };
};

// Get filtered active products with pagination.
const findAllProducts = async (limit, offset, filters = {}) => {
  const { whereClause, values } = buildProductFilters(filters);

  values.push(limit);
  const limitPosition = values.length;

  values.push(offset);
  const offsetPosition = values.length;

  const result = await pool.query(
    `SELECT id, name, description, price, stock_quantity,
            image_url, is_active, created_at, updated_at
     FROM products
     WHERE ${whereClause}
     ORDER BY created_at DESC, id DESC
     LIMIT $${limitPosition} OFFSET $${offsetPosition}`,
    values,
  );

  return result.rows;
};

// Count products matching the same filters.
const countAllProducts = async (filters = {}) => {
  const { whereClause, values } = buildProductFilters(filters);

  const result = await pool.query(
    `SELECT COUNT(*) AS total
     FROM products
     WHERE ${whereClause}`,
    values,
  );

  return Number(result.rows[0].total);
};

// Find one active product
const findProductById = async (id) => {
  const result = await pool.query(
    `SELECT id, name, description, price, stock_quantity,
            image_url, is_active, created_at, updated_at
     FROM products
     WHERE id = $1 AND is_active = TRUE`,
    [id],
  );

  return result.rows[0] || null;
};

// Create product
const createProduct = async (productData) => {
  const {
    name,
    description,
    price,
    stockQuantity = 0,
    imageUrl = null,
  } = productData;

  const result = await pool.query(
    `INSERT INTO products (
        name, description, price, stock_quantity, image_url
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, description, price, stock_quantity,
               image_url, is_active, created_at, updated_at`,
    [name, description || null, price, stockQuantity, imageUrl],
  );

  return result.rows[0];
};

// Update product
const updateProduct = async (id, productData) => {
  const columnMap = {
    name: "name",
    description: "description",
    price: "price",
    stockQuantity: "stock_quantity",
    imageUrl: "image_url",
  };

  const values = [];
  const updates = [];

  for (const [key, column] of Object.entries(columnMap)) {
    if (Object.prototype.hasOwnProperty.call(productData, key)) {
      values.push(productData[key]);
      updates.push(`${column} = $${values.length}`);
    }
  }

  updates.push("updated_at = CURRENT_TIMESTAMP");
  values.push(id);

  const result = await pool.query(
    `UPDATE products
     SET ${updates.join(", ")}
     WHERE id = $${values.length} AND is_active = TRUE
     RETURNING id, name, description, price, stock_quantity,
               image_url, is_active, created_at, updated_at`,
    values,
  );

  return result.rows[0] || null;
};

// Soft-delete product
const deleteProduct = async (id) => {
  const result = await pool.query(
    `UPDATE products
     SET is_active = FALSE,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND is_active = TRUE
     RETURNING id`,
    [id],
  );

  return result.rowCount > 0;
};

module.exports = {
  findAllProducts,
  countAllProducts,
  findProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};

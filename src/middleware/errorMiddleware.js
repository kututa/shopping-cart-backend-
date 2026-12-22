const errorMiddleware = (error, req, res, next) => {
  console.error(error);

  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || 500;
  let message = error.message || "Internal server error";

  // Handle common PostgreSQL errors safely
  switch (error.code) {
    case "23505":
      statusCode = 409;
      message = "A record with this information already exists";
      break;

    case "23503":
      statusCode = 409;
      message = "This operation conflicts with an existing record";
      break;

    case "23514":
      statusCode = 400;
      message = "The provided data violates a database constraint";
      break;

    case "23502":
    case "22P02":
      statusCode = 400;
      message = "Invalid or missing data provided";
      break;

    default:
      break;
  }

  // Never expose internal server or database details
  if (statusCode >= 500) {
    statusCode = 500;
    message = "Internal server error";
  }

  const response = {
    success: false,
    message,
    statusCode,
  };

  // Include validation details when available
  if (error.errors) {
    response.errors = error.errors;
  }

  res.status(statusCode).json(response);
};

module.exports = errorMiddleware;

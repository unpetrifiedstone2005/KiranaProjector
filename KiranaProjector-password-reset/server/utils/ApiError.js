/**
 * An error the API throws on purpose. It carries an HTTP status, a stable
 * machine-readable code (for the frontend to switch on), and optional details.
 * Anything that is NOT an ApiError reaching the error handler is treated as a bug (500).
 */
export default class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, 'VALIDATION_ERROR', message, details);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  static conflict(code, message, details) {
    return new ApiError(409, code, message, details);
  }
}

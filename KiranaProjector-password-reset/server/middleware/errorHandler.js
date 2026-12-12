import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';

/** Unknown routes: turned into a normal ApiError so the response shape stays consistent. */
export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Centralised error handler: the only place that writes error responses.
 * Every error leaves the API in one shape:
 *   { success: false, error: { code, message, details? } }
 *
 * Express 5 forwards rejected promises from async handlers here automatically,
 * so controllers need no try/catch.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on our side';
  let details;

  if (err instanceof ApiError) {
    ({ statusCode: status, code, message, details } = err);
  } else if (err instanceof mongoose.Error.ValidationError) {
    // Schema-level rules (backup to Zod, e.g. sellingPrice ≥ costPrice on PATCH)
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Data validation failed';
    details = Object.values(err.errors).map((e) => ({ location: 'body', field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    code = 'INVALID_ID';
    message = `Invalid value for ${err.path}`;
  } else if (err?.code === 11000) {
    // MongoDB unique-index violation
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    status = 409;
    code = 'DUPLICATE_KEY';
    message = `A record with this ${field} already exists`;
    details = [{ location: 'body', field, message: `${field} must be unique` }];
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body is not valid JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large';
  }

  if (status >= 500 && process.env.NODE_ENV !== 'test') console.error(err);

  res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(details && { details }),
      ...(status >= 500 && process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  });
}

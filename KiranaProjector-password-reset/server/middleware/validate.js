import ApiError from '../utils/ApiError.js';

/**
 * Validates req.params / req.query / req.body against Zod schemas.
 *
 * Parsed (trimmed, coerced, defaulted) values go to `req.validated`, and controllers
 * read only from there, so unvalidated input never reaches the database.
 * We don't overwrite req.query because Express 5 makes it a read-only getter.
 *
 * All failing fields are reported together, so a form can highlight every error at once.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.validated = {};
  const details = [];

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) {
      req.validated[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        details.push({ location: part, field: issue.path.join('.') || part, message: issue.message });
      }
    }
  }

  if (details.length) throw ApiError.badRequest('Request validation failed', details);
  next();
};

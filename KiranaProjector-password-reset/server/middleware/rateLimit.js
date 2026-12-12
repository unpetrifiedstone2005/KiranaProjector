import ApiError from '../utils/ApiError.js';

/**
 * Small in-memory rate limiter for the login route, to slow down password guessing.
 * Counts FAILED attempts per IP + email within a time window; a successful login
 * resets the count.
 *
 * In-memory is fine for a single server process. With several instances you would
 * move this to a shared store such as Redis.
 */
export function createLoginLimiter({ max = 5, windowMs = 15 * 60 * 1000 } = {}) {
  const attempts = new Map(); // key → { count, resetAt }

  const keyOf = (req) => `${req.ip}|${String(req.body?.email ?? '').toLowerCase()}`;

  function guard(req, _res, next) {
    const entry = attempts.get(keyOf(req));
    if (entry && entry.resetAt > Date.now() && entry.count >= max) {
      const minutes = Math.ceil((entry.resetAt - Date.now()) / 60000);
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', `Too many failed logins. Try again in ${minutes} minute(s)`);
    }
    next();
  }

  function recordFailure(req) {
    const key = keyOf(req);
    const entry = attempts.get(key);
    if (!entry || entry.resetAt <= Date.now()) attempts.set(key, { count: 1, resetAt: Date.now() + windowMs });
    else entry.count += 1;
  }

  const recordSuccess = (req) => attempts.delete(keyOf(req));

  return { guard, recordFailure, recordSuccess };
}

export const loginLimiter = createLoginLimiter();

// "Forgot password" requests: every request counts (call recordFailure each time),
// at most 3 per IP + email per 15 minutes, so the form can't be used to spam someone's inbox.
export const forgotPasswordLimiter = createLoginLimiter({ max: 3 });

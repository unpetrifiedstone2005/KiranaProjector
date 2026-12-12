/**
 * JWT + cookie helpers.
 *
 * Flow: login → server signs a JWT { sub: userId, role } → sends it in an httpOnly
 * cookie → the browser attaches the cookie to every API request automatically →
 * requireAuth verifies it.
 *
 * Why an httpOnly cookie rather than localStorage: JavaScript on the page cannot read
 * an httpOnly cookie, so a cross-site-scripting bug can't steal the token.
 * CSRF is limited by SameSite (Lax in development; None+Secure is needed in production
 * when the frontend and API are on different domains) plus a strict CORS allow-list,
 * and every state-changing request is a JSON or text/csv POST/PATCH/DELETE, which
 * cross-site forms can't send without CORS approval.
 */
import jwt from 'jsonwebtoken';

export const AUTH_COOKIE = 'kiq_token';
const DEFAULT_EXPIRES_IN = '7d';

/** Fails fast if JWT_SECRET is missing: an app without a secret must not start. */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret) {
    if (secret.length < 32 && process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be at least 32 characters in production');
    }
    return secret;
  }
  if (process.env.NODE_ENV === 'test') return 'test-only-secret-not-for-real-use-0123456789';
  throw new Error('JWT_SECRET is not set. Add a long random value to server/.env');
}

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, tv: user.tokenVersion }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_EXPIRES_IN,
  });
}

/** Returns the decoded payload, or null for a missing / expired / tampered token. */
export function verifyToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}

function cookieOptions() {
  const production = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true, // not readable from JavaScript
    secure: production, // HTTPS only in production (localhost dev runs on http)
    sameSite: production ? 'none' : 'lax', // cross-domain frontend in production needs 'none'
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // matches the default token lifetime
  };
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE, token, cookieOptions());
}

export function clearAuthCookie(res) {
  const { maxAge, ...opts } = cookieOptions(); // clearCookie must match the original options
  res.clearCookie(AUTH_COOKIE, opts);
}

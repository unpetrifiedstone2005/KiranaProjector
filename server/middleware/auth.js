import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { AUTH_COOKIE, verifyToken } from '../services/authService.js';

/**
 * Requires a valid login. Reads the JWT from the httpOnly cookie (browser) or an
 * "Authorization: Bearer <token>" header (handy for Postman / scripts).
 *
 * The user is re-loaded from the database on every request, so a deleted user or a
 * changed role takes effect immediately instead of when the token expires.
 */
export async function requireAuth(req, _res, next) {
  const header = req.get('authorization');
  const token = req.cookies?.[AUTH_COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);

  const payload = verifyToken(token);
  if (!payload) throw new ApiError(401, 'UNAUTHENTICATED', 'Please log in to continue');

  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Your account no longer exists. Please log in again');
  if ((payload.tv ?? 0) !== user.tokenVersion) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Your session has expired. Please log in again');
  }

  req.user = user;
  next();
}

/** Allows only the listed roles. Use after requireAuth. */
export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!roles.includes(req.user?.role)) {
      throw new ApiError(403, 'FORBIDDEN', `This action needs the ${roles.join(' or ')} role`);
    }
    next();
  };

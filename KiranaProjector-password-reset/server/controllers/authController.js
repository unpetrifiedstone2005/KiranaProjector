import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { forgotPasswordLimiter, loginLimiter } from '../middleware/rateLimit.js';
import { sendPasswordResetEmail } from '../services/mailService.js';
import { clearAuthCookie, setAuthCookie, signToken } from '../services/authService.js';

// A real bcrypt hash of a random string. Comparing against it when the email doesn't
// exist makes "unknown email" take as long as "wrong password", so response timing
// doesn't reveal which emails are registered.
const DUMMY_HASH = '$2b$10$Ib8DguDosqW3tEZPggQYt.3m2m76gJ7b92EWLF2XEif9VePV1BO5y';

const publicUser = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role });

/** GET /api/auth/setup-status → { needsSetup } : true until the first owner exists */
export async function setupStatus(_req, res) {
  const count = await User.estimatedDocumentCount();
  res.json({ success: true, data: { needsSetup: count === 0 } });
}

/** POST /api/auth/setup → creates the FIRST owner and logs them in. Refused once any user exists. */
export async function setup(req, res) {
  if (await User.exists({})) {
    throw ApiError.conflict('ALREADY_SET_UP', 'An account already exists. Ask the owner to create one for you');
  }
  const { name, email, password } = req.validated.body;
  const user = await User.create({ name, email, role: 'owner', passwordHash: await User.hashPassword(password) });
  setAuthCookie(res, signToken(user));
  res.status(201).json({ success: true, data: publicUser(user) });
}

/** POST /api/auth/login { email, password } */
export async function login(req, res) {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  let passwordOk = false;
  if (user) passwordOk = await user.checkPassword(password);
  else await bcrypt.compare(password, DUMMY_HASH); // same work as a real check, result ignored

  if (!passwordOk) {
    loginLimiter.recordFailure(req);
    // Same message for unknown email and wrong password: don't reveal which one it was
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  loginLimiter.recordSuccess(req);
  setAuthCookie(res, signToken(user));
  res.json({ success: true, data: publicUser(user) });
}

/** POST /api/auth/logout */
export function logout(_req, res) {
  clearAuthCookie(res);
  res.json({ success: true, data: null });
}

/** GET /api/auth/me → the logged-in user (the frontend calls this on page load) */
export function me(req, res) {
  res.json({ success: true, data: publicUser(req.user) });
}

/** POST /api/auth/change-password */
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.validated.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Your account no longer exists. Please log in again');
  if (!(await user.checkPassword(currentPassword))) {
    throw new ApiError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();

  setAuthCookie(res, signToken(user));
  res.json({ success: true, data: publicUser(user) });
}

/* ------------------------------------------------------------------ */
/* Forgot password (logged out)                                        */
/* ------------------------------------------------------------------ */

const RESET_TOKEN_MINUTES = 30;
const FORGOT_MESSAGE = 'If an account exists for that email, a reset link has been sent.';
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Where the reset link points: APP_URL, or the first allowed frontend origin
function appUrl() {
  const fallback = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0];
  return (process.env.APP_URL || fallback).trim().replace(/\/$/, '');
}

/**
 * POST /api/auth/forgot-password { email }
 * Always answers with the same message, whether or not the email exists, so the
 * form can't be used to find out who has an account.
 */
export async function forgotPassword(req, res) {
  forgotPasswordLimiter.recordFailure(req); // every request counts towards the limit
  const { email } = req.validated.body;
  const user = await User.findOne({ email });

  if (user) {
    // 32 random bytes = a 64-character hex token. Only its hash is stored; a new request
    // replaces any earlier token, so only the latest link works.
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha256(token);
    user.resetTokenExpires = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);
    await user.save();
    await sendPasswordResetEmail(user.email, `${appUrl()}/reset-password?token=${token}`);
  }

  res.json({ success: true, data: { message: FORGOT_MESSAGE } });
}

/**
 * POST /api/auth/reset-password { token, newPassword }
 * Sets a new password from an emailed link. The token works once and expires after
 * 30 minutes. Every existing session is signed out (tokenVersion + 1); the user then
 * signs in with the new password.
 */
export async function resetPasswordWithToken(req, res) {
  const { token, newPassword } = req.validated.body;
  const user = await User.findOne({
    resetTokenHash: sha256(token),
    resetTokenExpires: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpires');

  // Same error for wrong, used and expired tokens: no hints about which it was
  if (!user) throw new ApiError(400, 'INVALID_OR_EXPIRED_TOKEN', 'This reset link is invalid or has expired');

  user.passwordHash = await User.hashPassword(newPassword);
  user.tokenVersion += 1;
  user.resetTokenHash = undefined; // single use
  user.resetTokenExpires = undefined;
  await user.save();

  res.json({ success: true, data: { message: 'Password updated. You can now sign in.' } });
}

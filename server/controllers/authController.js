import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { loginLimiter } from '../middleware/rateLimit.js';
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

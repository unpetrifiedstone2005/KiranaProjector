import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { forgotPasswordLimiter, loginLimiter } from '../middleware/rateLimit.js';
import { changePasswordBody, forgotPasswordBody, loginBody, resetWithTokenBody, setupBody } from '../validators/authValidators.js';
import {
  changePassword,
  forgotPassword,
  login,
  logout,
  me,
  resetPasswordWithToken,
  setup,
  setupStatus,
} from '../controllers/authController.js';

const router = Router();

router.get('/setup-status', setupStatus);
router.post('/setup', validate({ body: setupBody }), setup);
router.post('/login', validate({ body: loginBody }), loginLimiter.guard, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/forgot-password', validate({ body: forgotPasswordBody }), forgotPasswordLimiter.guard, forgotPassword);
router.post('/reset-password', validate({ body: resetWithTokenBody }), resetPasswordWithToken);
router.post('/change-password', requireAuth, validate({ body: changePasswordBody }), changePassword);

export default router;

import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { changePasswordBody, loginBody, setupBody } from '../validators/authValidators.js';
import { changePassword, login, logout, me, setup, setupStatus } from '../controllers/authController.js';

const router = Router();

router.get('/setup-status', setupStatus);
router.post('/setup', validate({ body: setupBody }), setup);
router.post('/login', validate({ body: loginBody }), loginLimiter.guard, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.post('/change-password', requireAuth, validate({ body: changePasswordBody }), changePassword);

export default router;

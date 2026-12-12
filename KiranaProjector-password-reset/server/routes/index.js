import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../middleware/auth.js';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import productRoutes from './productRoutes.js';
import saleRoutes from './saleRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';
import importRoutes from './importRoutes.js';

const router = Router();

/*
 * Access rules
 * ------------
 * public           GET /health, /auth/setup-status, POST /auth/setup, /auth/login, /auth/logout
 * any logged-in    products (read), restock, sales, analytics, /auth/me
 * owner only       products (create / edit / delete), imports, users
 * Product write rules live in productRoutes.js, so reads stay open to staff.
 */

router.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ success: dbUp, data: { api: 'up', database: dbUp ? 'up' : 'down' } });
});

router.use('/auth', authRoutes);

router.use('/products', requireAuth, productRoutes);
router.use('/sales', requireAuth, saleRoutes);
router.use('/analytics', requireAuth, analyticsRoutes);
router.use('/import', requireAuth, requireRole('owner'), importRoutes);
router.use('/users', requireAuth, requireRole('owner'), userRoutes);

export default router;

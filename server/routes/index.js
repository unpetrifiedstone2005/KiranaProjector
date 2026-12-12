import { Router } from 'express';
import mongoose from 'mongoose';
import productRoutes from './productRoutes.js';
import saleRoutes from './saleRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';
import importRoutes from './importRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ success: dbUp, data: { api: 'up', database: dbUp ? 'up' : 'down' } });
});

router.use('/products', productRoutes);
router.use('/sales', saleRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/import', importRoutes);

export default router;

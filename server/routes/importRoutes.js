import express, { Router } from 'express';
import { importProducts, importSales } from '../controllers/importController.js';

const router = Router();

// Only these routes accept large text bodies; the rest of the API keeps the 10 KB JSON limit.
const csvText = express.text({ type: ['text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel'], limit: '2mb' });

router.post('/products', csvText, importProducts);
router.post('/sales', csvText, importSales);

export default router;

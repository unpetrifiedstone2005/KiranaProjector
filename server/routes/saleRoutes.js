import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { bulkSalesBody, createSaleBody, listSalesQuery } from '../validators/saleValidators.js';
import { createBulkSales, createSale, listSales } from '../controllers/saleController.js';

const router = Router();

router
  .route('/')
  .get(validate({ query: listSalesQuery }), listSales)
  .post(validate({ body: createSaleBody }), createSale);

router.post('/bulk', validate({ body: bulkSalesBody }), createBulkSales);

export default router;

import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { idParams } from '../validators/common.js';
import { createProductBody, listProductsQuery, restockBody, updateProductBody } from '../validators/productValidators.js';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  restockProduct,
  updateProduct,
} from '../controllers/productController.js';

const router = Router();
const ownerOnly = requireRole('owner'); // staff can view and restock, but not change the catalogue

router
  .route('/')
  .get(validate({ query: listProductsQuery }), listProducts)
  .post(ownerOnly, validate({ body: createProductBody }), createProduct);

router
  .route('/:id')
  .get(validate({ params: idParams }), getProduct)
  .patch(ownerOnly, validate({ params: idParams, body: updateProductBody }), updateProduct)
  .delete(ownerOnly, validate({ params: idParams }), deleteProduct);

router.post('/:id/restock', validate({ params: idParams, body: restockBody }), restockProduct);

export default router;

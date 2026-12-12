import { Router } from 'express';
import { validate } from '../middleware/validate.js';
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

router
  .route('/')
  .get(validate({ query: listProductsQuery }), listProducts)
  .post(validate({ body: createProductBody }), createProduct);

router
  .route('/:id')
  .get(validate({ params: idParams }), getProduct)
  .patch(validate({ params: idParams, body: updateProductBody }), updateProduct)
  .delete(validate({ params: idParams }), deleteProduct);

router.post('/:id/restock', validate({ params: idParams, body: restockBody }), restockProduct);

export default router;

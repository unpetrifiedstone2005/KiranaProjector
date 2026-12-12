import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createUserBody } from '../validators/authValidators.js';
import { createUser, deleteUser, listUsers } from '../controllers/userController.js';

// Mounted behind requireAuth + requireRole('owner') in routes/index.js
const router = Router();

router.route('/').get(listUsers).post(validate({ body: createUserBody }), createUser);
router.delete('/:id', validate({ params: idParams }), deleteUser);

export default router;

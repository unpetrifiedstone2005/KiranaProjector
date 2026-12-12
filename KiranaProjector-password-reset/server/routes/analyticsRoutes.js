import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { forecastOptionsQuery, idParams } from '../validators/common.js';
import { getConfig, getForecast, getReorders, getSummary } from '../controllers/analyticsController.js';

const router = Router();

router.get('/summary', validate({ query: forecastOptionsQuery }), getSummary);
router.get('/reorders', validate({ query: forecastOptionsQuery }), getReorders);
router.get('/forecast/:id', validate({ params: idParams, query: forecastOptionsQuery }), getForecast);
router.get('/config', getConfig);

export default router;

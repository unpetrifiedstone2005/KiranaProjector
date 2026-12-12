import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import apiRoutes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

/**
 * Builds the Express app without starting it or connecting to MongoDB.
 * Tests (Phase 4) import this and drive it with supertest against an in-memory DB.
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '10kb' })); // small bodies only; blocks oversized payloads
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.use('/api', apiRoutes);

  // Order matters: unknown routes, then the error handler (must be last)
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

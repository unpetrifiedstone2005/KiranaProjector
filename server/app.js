import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import apiRoutes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

/**
 * Allowed browser origins, from CLIENT_ORIGIN (comma-separated for several, e.g.
 * "http://localhost:5173,https://kiranaprojector.vercel.app").
 */
export function allowedOrigins() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, '')) // a trailing slash would never match the Origin header
    .filter(Boolean);
}

/**
 * Builds the Express app without starting it or connecting to MongoDB.
 * Tests import this and drive it with supertest against a test database.
 */
export function createApp() {
  const app = express();
  const origins = allowedOrigins();

  app.disable('x-powered-by');

  // Behind a host's proxy (Render, Railway…), trust it so req.ip is the real client IP
  // (used by the login rate limiter) and secure cookies work over its HTTPS.
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

  /*
   * CORS: only listed origins may call the API from a browser, and `credentials: true`
   * lets the browser send the login cookie with those requests. With credentials,
   * the allowed origin must be an exact value, never "*".
   * Requests with no Origin header (curl, Postman, server-to-server) aren't affected:
   * CORS is a browser rule, and the login check still protects those routes.
   */
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || origins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600, // browsers may cache the preflight answer for 10 minutes
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '10kb' })); // small bodies only; CSV imports use their own 2 MB parser
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.use('/api', apiRoutes);

  // Order matters: unknown routes, then the error handler (must be last)
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

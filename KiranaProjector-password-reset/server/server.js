import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { getJwtSecret } from './services/authService.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  getJwtSecret(); // refuse to start without a JWT secret, rather than fail on the first login
  await connectDB(); // connect first, so the API never serves requests without a database
  const server = createApp().listen(PORT, () => console.log(`KiranaProjector API listening on http://localhost:${PORT}/api`));

  // Graceful shutdown: stop taking requests, let in-flight ones finish, then close Mongo
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

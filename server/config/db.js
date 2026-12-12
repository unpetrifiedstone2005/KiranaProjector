import mongoose from 'mongoose';

/**
 * Opens one shared Mongoose connection. The app server, the seed script and the
 * tests all call this, so connection settings live in a single place.
 */
export async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not set. Copy server/.env.example to server/.env');
  }

  mongoose.set('strictQuery', true); // drop filter fields that aren't in the schema

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000, // fail fast if Mongo isn't running
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  }
  return conn;
}

export async function disconnectDB() {
  await mongoose.connection.close();
}

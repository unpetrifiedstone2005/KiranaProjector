/**
 * Shared database setup for the API test files.
 *
 * Database used, in order of preference:
 *  1. MONGO_TEST_URI, if set
 *  2. the same server as MONGO_URI (e.g. your Atlas cluster), but a separate database
 *     with "_test" appended to its name, so your real data is never touched
 *  3. an in-memory MongoDB from mongodb-memory-server (downloads a binary on first run)
 *
 * Safety: refuses to run unless the database name contains "test", because the
 * collections are wiped before every test and the database is dropped at the end.
 */
import 'dotenv/config'; // Vitest doesn't read .env files itself
import { afterAll, beforeAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { connectDB } from '../../config/db.js';
import Product from '../../models/Product.js';
import Sale from '../../models/Sale.js';
import User from '../../models/User.js';
import { addDays, todayInStoreTZ } from '../../utils/dates.js';

/**
 * Same server as MONGO_URI, but a separate database with "_test" appended, e.g.
 * mongodb+srv://u:p@cluster0.x.mongodb.net/kiranaprojector?retryWrites=true
 *   → mongodb+srv://u:p@cluster0.x.mongodb.net/kiranaprojector_test?retryWrites=true
 */
export function deriveTestUri(uri) {
  if (!uri) return undefined;
  // "\/*" swallows any number of slashes after the host, so ".net//kiranaprojector" works too
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/?]+)\/*([^?]*)(\?.*)?$/);
  if (!match) return undefined;
  const [, base, dbName, query = ''] = match;
  const name = dbName.replace(/\//g, '') || 'kiranaiq';
  return `${base}/${name.endsWith('_test') ? name : `${name}_test`}${query}`;
}

/** Registers connect / clean / drop hooks for the calling test file. */
export function useTestDatabase() {
  let memoryServer;

  beforeAll(async () => {
    let uri = process.env.MONGO_TEST_URI || deriveTestUri(process.env.MONGO_URI);
    if (!uri) {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri('kiranaiq_test');
    }
    await connectDB(uri);
    if (!/test/i.test(mongoose.connection.name)) {
      await mongoose.connection.close();
      throw new Error(`Refusing to run tests against "${mongoose.connection.name}": the database name must contain "test"`);
    }
    // Print where the tests are running so it's never ambiguous (Atlas, local, or in-memory)
    const source = process.env.MONGO_TEST_URI ? 'MONGO_TEST_URI' : process.env.MONGO_URI ? 'MONGO_URI (+ "_test")' : 'in-memory MongoDB';
    console.log(`[tests] database: ${mongoose.connection.host}/${mongoose.connection.name} (from ${source})`);
    await Promise.all([Product.syncIndexes(), Sale.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([Product.deleteMany({}), Sale.deleteMany({})]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
    await memoryServer?.stop();
  });
}

/**
 * Gives a product `days` of history selling `perDay` units each day (ending yesterday).
 * createdAt is moved back too, because the engine ignores days before a product existed.
 */
export async function addHistory(productId, perDay, days = 30) {
  const today = todayInStoreTZ();
  await Product.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(String(productId)) },
    { $set: { createdAt: addDays(today, -days) } }
  );
  await Sale.insertMany(
    Array.from({ length: days }, (_, i) => ({ product: productId, quantity: perDay, date: addDays(today, -(i + 1)), unitPrice: 10 }))
  );
}

/** Creates a user directly in the database (bypassing the API). */
export async function createTestUser({ role = 'owner', email, password = 'password123', name = `Test ${role}` } = {}) {
  const address = email ?? `${role}-${new mongoose.Types.ObjectId()}@test.local`;
  const user = await User.create({ name, email: address, role, passwordHash: await User.hashPassword(password) });
  return { user, email: address, password };
}

/**
 * Returns a supertest *agent* logged in with the given role. An agent keeps cookies
 * between requests like a browser does, so every request it makes carries the
 * httpOnly login cookie.
 */
export async function loginAs(app, role = 'owner') {
  const { email, password } = await createTestUser({ role });
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`Test login failed (${res.status}): ${JSON.stringify(res.body)}`);
  return agent;
}

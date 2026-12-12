/**
 * Authentication, roles and CORS.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import User from '../models/User.js';
import { AUTH_COOKIE, getJwtSecret } from '../services/authService.js';
import { createTestUser, loginAs, useTestDatabase } from './helpers/testDb.js';

const app = createApp();
useTestDatabase();

const cookieFrom = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${AUTH_COOKIE}=`));

describe('First-run setup', () => {
  it('creates the first owner, logs them in, then refuses a second setup', async () => {
    await User.deleteMany({});
    const status = await request(app).get('/api/auth/setup-status');
    expect(status.body.data.needsSetup).toBe(true);

    const res = await request(app).post('/api/auth/setup').send({ name: 'Asha', email: 'ASHA@Shop.in', password: 'longenough1' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: 'asha@shop.in', role: 'owner' });
    expect(res.body.data.passwordHash).toBeUndefined();
    expect(cookieFrom(res)).toBeDefined();

    const again = await request(app).post('/api/auth/setup').send({ name: 'Eve', email: 'eve@x.in', password: 'longenough1' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_SET_UP');
  });
});

describe('Login, session and logout', () => {
  let creds;
  beforeAll(async () => {
    creds = await createTestUser({ role: 'staff', email: 'ravi@shop.in', password: 'correct-horse' });
  });

  it('sets an httpOnly cookie and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'RAVI@shop.in', password: 'correct-horse' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ _id: expect.any(String), name: expect.any(String), email: 'ravi@shop.in', role: 'staff' });

    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const stored = await User.findOne({ email: 'ravi@shop.in' }).select('+passwordHash');
    expect(stored.passwordHash).not.toBe('correct-horse');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$10\$/); // bcrypt
  });

  it('gives the same answer for an unknown email and a wrong password', async () => {
    const wrongPw = await request(app).post('/api/auth/login').send({ email: creds.email, password: 'nope-nope' });
    const noUser = await request(app).post('/api/auth/login').send({ email: 'nobody@shop.in', password: 'nope-nope' });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body).toEqual(noUser.body);
  });

  it('/auth/me works with the cookie, and logout clears it', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: creds.email, password: creds.password });
    expect((await agent.get('/api/auth/me')).body.data.email).toBe('ravi@shop.in');

    const out = await agent.post('/api/auth/logout');
    expect(cookieFrom(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('also accepts a Bearer token (for API clients like Postman)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: creds.email, password: creds.password });
    const token = cookieFrom(res).split(';')[0].split('=')[1];
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
  });

  it('locks out an IP + email after 5 failed attempts', async () => {
    const { email } = await createTestUser({ role: 'staff', email: 'target@shop.in' });
    for (let i = 0; i < 5; i += 1) await request(app).post('/api/auth/login').send({ email, password: `wrong-${i}` });
    const blocked = await request(app).post('/api/auth/login').send({ email, password: 'password123' }); // even the right one
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });
});

describe('Protected routes', () => {
  it('rejects requests without a login', async () => {
    for (const path of ['/api/products', '/api/sales', '/api/analytics/summary', '/api/users']) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('rejects tampered and expired tokens', async () => {
    const { user } = await createTestUser({ role: 'owner' });
    const forged = jwt.sign({ sub: String(user._id), role: 'owner' }, 'some-other-secret');
    const expired = jwt.sign({ sub: String(user._id), role: 'owner' }, getJwtSecret(), { expiresIn: -10 });

    for (const token of [forged, expired, 'not-a-jwt']) {
      const res = await request(app).get('/api/products').set('Cookie', `${AUTH_COOKIE}=${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('rejects a valid token for a user that has since been deleted', async () => {
    const { user, email, password } = await createTestUser({ role: 'staff' });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password });
    await user.deleteOne();
    expect((await agent.get('/api/products')).status).toBe(401);
  });
});

describe('Roles', () => {
  let staff;
  let owner;
  beforeAll(async () => {
    staff = await loginAs(app, 'staff');
    owner = await loginAs(app, 'owner');
  });

  it('staff can view data and log sales', async () => {
    expect((await staff.get('/api/products')).status).toBe(200);
    expect((await staff.get('/api/analytics/summary')).status).toBe(200);
    // A validation error (400), not 403, proves staff got past the role check
    expect((await staff.post('/api/sales').send({})).status).toBe(400);
  });

  it('staff cannot change the catalogue, import data or manage users', async () => {
    const product = { name: 'Thing', skuCode: 'T-1', category: 'Snacks', unit: 'pack', costPrice: 1, sellingPrice: 2 };
    const attempts = [
      staff.post('/api/products').send(product),
      staff.patch('/api/products/507f1f77bcf86cd799439011').send({ name: 'X' }),
      staff.delete('/api/products/507f1f77bcf86cd799439011'),
      staff.post('/api/import/products').set('Content-Type', 'text/csv').send('a,b\n1,2'),
      staff.get('/api/users'),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('owner can create and delete staff accounts, but not delete themselves', async () => {
    const created = await owner.post('/api/users').send({ name: 'New Staff', email: 'new@shop.in', password: 'longenough1' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ role: 'staff', email: 'new@shop.in' });
    expect(created.body.data.passwordHash).toBeUndefined();

    const dup = await owner.post('/api/users').send({ name: 'Dup', email: 'new@shop.in', password: 'longenough1' });
    expect(dup.status).toBe(409);

    const me = (await owner.get('/api/auth/me')).body.data;
    const self = await owner.delete(`/api/users/${me._id}`);
    expect(self.body.error.code).toBe('CANNOT_DELETE_SELF');

    const removed = await owner.delete(`/api/users/${created.body.data._id}`);
    expect(removed.status).toBe(200);
  });
});

describe('CORS', () => {
  it('allows the configured frontend origin with credentials', async () => {
    const res = await request(app)
      .options('/api/products')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('gives no CORS approval to other origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

/**
 * Logged-out "forgot password": request a link, then reset with the emailed token.
 * In tests, mailService puts messages in `outbox` instead of sending them.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import User from '../models/User.js';
import { outbox } from '../services/mailService.js';
import { createTestUser, useTestDatabase } from './helpers/testDb.js';

const app = createApp();
useTestDatabase();

const GENERIC = 'If an account exists for that email, a reset link has been sent.';
const tokenFrom = (link) => new URL(link).searchParams.get('token');

// Each test uses its own email, so the per-email rate limit never interferes between tests
let n = 0;
const freshEmail = () => `forgot-${Date.now()}-${(n += 1)}@shop.in`;

async function requestLink(email) {
  return request(app).post('/api/auth/forgot-password').send({ email });
}

beforeEach(() => {
  outbox.length = 0;
});

describe('POST /api/auth/forgot-password', () => {
  it('gives the same answer for an unknown email and sends nothing', async () => {
    const res = await requestLink(freshEmail());
    expect(res.status).toBe(200);
    expect(res.body.data.message).toBe(GENERIC);
    expect(outbox).toHaveLength(0);
  });

  it('emails a one-time link with a 64-character token for a known email', async () => {
    const { email } = await createTestUser({ role: 'staff', email: freshEmail() });
    const res = await requestLink(email.toUpperCase()); // emails are case-insensitive
    expect(res.status).toBe(200);
    expect(res.body.data.message).toBe(GENERIC);

    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe(email);
    expect(outbox[0].link).toMatch(/\/reset-password\?token=[a-f0-9]{64}$/);

    // Only a hash is stored, never the token itself
    const stored = await User.findOne({ email }).select('+resetTokenHash +resetTokenExpires');
    expect(stored.resetTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.resetTokenHash).not.toBe(tokenFrom(outbox[0].link));
    expect(stored.resetTokenExpires.getTime()).toBeGreaterThan(Date.now());
  });

  it('limits requests to 3 per email in 15 minutes', async () => {
    const email = freshEmail();
    for (let i = 0; i < 3; i += 1) expect((await requestLink(email)).status).toBe(200);
    const blocked = await requestLink(email);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });
});

describe('POST /api/auth/reset-password', () => {
  it('sets the new password, signs out old sessions, and works only once', async () => {
    const { email, password } = await createTestUser({ role: 'staff', email: freshEmail(), password: 'old-password-1' });

    // A session that exists before the reset
    const oldSession = request.agent(app);
    expect((await oldSession.post('/api/auth/login').send({ email, password })).status).toBe(200);

    await requestLink(email);
    const token = tokenFrom(outbox[0].link);

    const res = await request(app).post('/api/auth/reset-password').send({ token, newPassword: 'new-password-1' });
    expect(res.status).toBe(200);

    expect((await oldSession.get('/api/auth/me')).status).toBe(401); // signed out everywhere
    expect((await request(app).post('/api/auth/login').send({ email, password })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'new-password-1' })).status).toBe(200);

    const again = await request(app).post('/api/auth/reset-password').send({ token, newPassword: 'another-pass-1' });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  it('only the most recent link works', async () => {
    const { email } = await createTestUser({ role: 'staff', email: freshEmail() });
    await requestLink(email);
    await requestLink(email);
    const [first, second] = outbox.map((m) => tokenFrom(m.link));

    const old = await request(app).post('/api/auth/reset-password').send({ token: first, newPassword: 'new-password-1' });
    expect(old.status).toBe(400);
    const latest = await request(app).post('/api/auth/reset-password').send({ token: second, newPassword: 'new-password-1' });
    expect(latest.status).toBe(200);
  });

  it('rejects an expired token', async () => {
    const { email } = await createTestUser({ role: 'staff', email: freshEmail() });
    await requestLink(email);
    const token = tokenFrom(outbox[0].link);
    await User.updateOne({ email }, { $set: { resetTokenExpires: new Date(Date.now() - 1000) } });

    const res = await request(app).post('/api/auth/reset-password').send({ token, newPassword: 'new-password-1' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');
  });

  it('rejects a made-up token and a too-short password', async () => {
    const madeUp = await request(app).post('/api/auth/reset-password').send({ token: 'a'.repeat(64), newPassword: 'new-password-1' });
    expect(madeUp.status).toBe(400);
    expect(madeUp.body.error.code).toBe('INVALID_OR_EXPIRED_TOKEN');

    const short = await request(app).post('/api/auth/reset-password').send({ token: 'a'.repeat(64), newPassword: 'short' });
    expect(short.status).toBe(400);
    expect(short.body.error.details[0].field).toBe('newPassword');
  });
});

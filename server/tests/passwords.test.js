import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { createTestUser, useTestDatabase } from './helpers/testDb.js';

const app = createApp();
useTestDatabase();

async function loginAgent(email, password) {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return agent;
}

describe('Owner password reset', () => {
  it('resets a staff password and invalidates the staff member’s existing session', async () => {
    const owner = await createTestUser({ role: 'owner' });
    const staff = await createTestUser({ role: 'staff' });
    const ownerAgent = await loginAgent(owner.email, owner.password);
    const staffAgent = await loginAgent(staff.email, staff.password);

    const reset = await ownerAgent.post(`/api/users/${staff.user._id}/reset-password`).send({
      newPassword: 'staff-new-password',
    });

    expect(reset.status).toBe(200);
    expect((await staffAgent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: staff.email, password: 'staff-new-password' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: staff.email, password: staff.password })).status).toBe(401);
  });

  it('denies staff resets and rejects owner self-reset and unknown users', async () => {
    const owner = await createTestUser({ role: 'owner' });
    const staff = await createTestUser({ role: 'staff' });
    const ownerAgent = await loginAgent(owner.email, owner.password);
    const staffAgent = await loginAgent(staff.email, staff.password);

    const staffReset = await staffAgent.post(`/api/users/${owner.user._id}/reset-password`).send({ newPassword: 'new-password-123' });
    expect(staffReset.status).toBe(403);

    const selfReset = await ownerAgent.post(`/api/users/${owner.user._id}/reset-password`).send({ newPassword: 'new-password-123' });
    expect(selfReset.status).toBe(409);
    expect(selfReset.body.error.code).toBe('CANNOT_RESET_SELF');

    const unknownUser = await ownerAgent.post('/api/users/507f1f77bcf86cd799439011/reset-password').send({ newPassword: 'new-password-123' });
    expect(unknownUser.status).toBe(404);
  });
});

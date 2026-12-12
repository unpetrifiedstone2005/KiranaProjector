import { z } from 'zod';
import { ROLES } from '../config/constants.js';

const email = z.string().trim().toLowerCase().pipe(z.email({ error: 'Enter a valid email address' }));
const password = z
  .string()
  .min(8, { error: 'Password must be at least 8 characters' })
  .max(72, { error: 'Password must be at most 72 characters' }); // bcrypt only uses the first 72 bytes
const name = z.string().trim().min(2, { error: 'Name must be at least 2 characters' }).max(60);

export const loginBody = z.strictObject({
  email,
  password: z.string().min(1, { error: 'Password is required' }),
});

// First-run setup: creates the very first owner account
export const setupBody = z.strictObject({ name, email, password });

// Owner creates a staff (or another owner) account
export const createUserBody = z.strictObject({ name, email, password, role: z.enum(ROLES).default('staff') });

export const changePasswordBody = z
  .strictObject({
    currentPassword: z.string().min(1, { error: 'Current password is required' }),
    newPassword: password,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    path: ['newPassword'],
    error: 'New password must differ from current password',
  });

export const resetPasswordBody = z.strictObject({ newPassword: password });

// Logged-out "forgot password": request a link, then use the token from the link
export const forgotPasswordBody = z.strictObject({ email });
export const resetWithTokenBody = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/, { error: 'This reset link is invalid' }),
  newPassword: password,
});

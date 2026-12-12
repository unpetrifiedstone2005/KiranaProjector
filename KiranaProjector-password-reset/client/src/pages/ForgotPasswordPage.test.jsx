// @vitest-environment jsdom
/**
 * Logged-out password reset screens: the "Forgot password?" link on the login page,
 * requesting a link, and setting a new password from the emailed link.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordPage from './ForgotPasswordPage.jsx';
import ResetPasswordPage from './ResetPasswordPage.jsx';
import LoginPage from './LoginPage.jsx';
import { AuthProvider } from '../hooks/useAuth.jsx';
import { authApi } from '../api/auth.js';

vi.mock('../api/auth.js', () => ({
  authApi: {
    me: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    setup: vi.fn(),
    setupStatus: vi.fn(),
    changePassword: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  },
  usersApi: {},
}));

const TOKEN = 'a'.repeat(64);
const GENERIC = 'If an account exists for that email, a reset link has been sent.';

function renderAt(path) {
  authApi.me.mockRejectedValue(new Error('401')); // logged out
  authApi.setupStatus.mockResolvedValue({ data: { needsSetup: false } });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Forgot password link on the login page', () => {
  it('leads from Sign in to the forgot-password page', async () => {
    renderAt('/login');
    fireEvent.click(await screen.findByRole('link', { name: /forgot password/i }));
    expect(await screen.findByRole('heading', { name: /forgot your password/i })).toBeTruthy();
  });
});

describe('ForgotPasswordPage', () => {
  it("sends the email to the API and shows the server's generic message", async () => {
    authApi.forgotPassword.mockResolvedValue({ data: { message: GENERIC } });
    renderAt('/forgot-password');

    type('Email', 'ravi@shop.in');
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect((await screen.findByRole('status')).textContent).toBe(GENERIC);
    expect(authApi.forgotPassword).toHaveBeenCalledWith('ravi@shop.in');
  });

  it('shows a rate-limit error and stays on the form', async () => {
    authApi.forgotPassword.mockRejectedValue(
      Object.assign(new Error('Too many failed logins. Try again in 15 minute(s)'), { code: 'TOO_MANY_ATTEMPTS', details: [] })
    );
    renderAt('/forgot-password');

    type('Email', 'ravi@shop.in');
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/too many/i);
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeTruthy();
  });
});

describe('ResetPasswordPage', () => {
  it('shows the expired-link message straight away when the URL has no valid token', async () => {
    renderAt('/reset-password');
    expect((await screen.findByRole('alert')).textContent).toMatch(/invalid or has expired/i);
    expect(screen.getByRole('link', { name: /request a new link/i })).toBeTruthy();
  });

  it("doesn't call the API when the passwords don't match", async () => {
    renderAt(`/reset-password?token=${TOKEN}`);
    type('New password', 'new-password-1');
    type('Confirm new password', 'different-1');
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(authApi.resetPassword).not.toHaveBeenCalled();
  });

  it('sends the token and new password, then offers to sign in', async () => {
    authApi.resetPassword.mockResolvedValue({ data: { message: 'Password updated. You can now sign in.' } });
    renderAt(`/reset-password?token=${TOKEN}`);
    type('New password', 'new-password-1');
    type('Confirm new password', 'new-password-1');
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }));

    await waitFor(() => expect(authApi.resetPassword).toHaveBeenCalledWith(TOKEN, 'new-password-1'));
    expect(await screen.findByRole('heading', { name: /password updated/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /go to sign in/i })).toBeTruthy();
  });

  it('shows the expired-link message when the server rejects the token', async () => {
    authApi.resetPassword.mockRejectedValue(
      Object.assign(new Error('This reset link is invalid or has expired'), { code: 'INVALID_OR_EXPIRED_TOKEN', details: [] })
    );
    renderAt(`/reset-password?token=${TOKEN}`);
    type('New password', 'new-password-1');
    type('Confirm new password', 'new-password-1');
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/invalid or has expired/i);
  });
});

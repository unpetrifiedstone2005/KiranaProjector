// @vitest-environment jsdom
/**
 * Login page: signs in, shows server errors, and switches to first-run setup
 * when the shop has no accounts yet.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage.jsx';
import { AuthProvider } from '../hooks/useAuth.jsx';
import { authApi } from '../api/auth.js';

vi.mock('../api/auth.js', () => ({
  authApi: { me: vi.fn(), login: vi.fn(), logout: vi.fn(), setup: vi.fn(), setupStatus: vi.fn() },
  usersApi: {},
}));

const OWNER = { _id: '1', name: 'Asha', email: 'asha@shop.in', role: 'owner' };

function renderLogin({ needsSetup = false } = {}) {
  authApi.me.mockRejectedValue(new Error('401')); // not logged in yet
  authApi.setupStatus.mockResolvedValue({ data: { needsSetup } });
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>HOME</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('LoginPage', () => {
  it('signs in and goes to the app', async () => {
    authApi.login.mockResolvedValue({ data: OWNER });
    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });

    type('Email', 'asha@shop.in');
    type('Password', 'secret-pass');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('HOME')).toBeTruthy();
    expect(authApi.login).toHaveBeenCalledWith('asha@shop.in', 'secret-pass');
  });

  it("shows the server's error and stays on the page", async () => {
    authApi.login.mockRejectedValue(Object.assign(new Error('Invalid email or password'), { details: [] }));
    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });

    type('Email', 'asha@shop.in');
    type('Password', 'wrong');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password');
    expect(screen.queryByText('HOME')).toBeNull();
  });

  it('shows field errors returned by the server under the right input', async () => {
    authApi.login.mockRejectedValue(
      Object.assign(new Error('Request validation failed'), { details: [{ field: 'email', message: 'Enter a valid email address' }] })
    );
    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });

    type('Email', 'not-an-email');
    type('Password', 'x');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
  });

  it('becomes the first-run setup form when there are no accounts', async () => {
    authApi.setup.mockResolvedValue({ data: OWNER });
    renderLogin({ needsSetup: true });

    expect(await screen.findByRole('heading', { name: 'Set up your shop' })).toBeTruthy();
    type('Your name', 'Asha');
    type('Email', 'asha@shop.in');
    type('Password', 'longenough1');
    fireEvent.click(screen.getByRole('button', { name: /create owner account/i }));

    await waitFor(() => expect(authApi.setup).toHaveBeenCalledWith({ name: 'Asha', email: 'asha@shop.in', password: 'longenough1' }));
    expect(await screen.findByText('HOME')).toBeTruthy();
  });

  it('shows the already-set-up message and switches back to sign in', async () => {
    renderLogin({ needsSetup: false });
    await screen.findByRole('heading', { name: 'Sign in' });
    fireEvent.click(screen.getByRole('tab', { name: 'Set up shop' }));

    expect(await screen.findByText('This shop is already set up. Ask the owner to create an account for you on the Users page.')).toBeTruthy();
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(authApi.setup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
  });

  it('can switch to sign in while the shop needs setup', async () => {
    renderLogin({ needsSetup: true });
    await screen.findByRole('heading', { name: 'Set up your shop' });
    fireEvent.click(screen.getByRole('tab', { name: 'Sign in' }));

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });
});

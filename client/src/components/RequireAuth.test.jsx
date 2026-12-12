// @vitest-environment jsdom
/**
 * The route guard: logged-out users are sent to the login page, staff are kept out
 * of owner-only pages, and an expired session (any 401 from the API) logs out.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RequireAuth from './RequireAuth.jsx';
import { AuthProvider } from '../hooks/useAuth.jsx';
import { UNAUTHORIZED_EVENT } from '../api/client.js';
import { authApi } from '../api/auth.js';

vi.mock('../api/auth.js', () => ({
  authApi: { me: vi.fn(), login: vi.fn(), logout: vi.fn(), setup: vi.fn(), setupStatus: vi.fn() },
  usersApi: {},
}));

const OWNER = { _id: '1', name: 'Asha', email: 'asha@shop.in', role: 'owner' };
const STAFF = { _id: '2', name: 'Ravi', email: 'ravi@shop.in', role: 'staff' };

function renderAt(path, user) {
  authApi.me.mockImplementation(() => (user ? Promise.resolve({ data: user }) : Promise.reject(new Error('401'))));
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>LOGIN PAGE</p>} />
          <Route path="/" element={<RequireAuth><p>DASHBOARD</p></RequireAuth>} />
          <Route path="/users" element={<RequireAuth roles={['owner']}><p>USERS PAGE</p></RequireAuth>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RequireAuth', () => {
  it('shows a loading state while the session is being checked', () => {
    authApi.me.mockReturnValue(new Promise(() => {})); // never answers
    render(
      <MemoryRouter>
        <AuthProvider>
          <RequireAuth><p>DASHBOARD</p></RequireAuth>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/checking your session/i)).toBeTruthy();
    expect(screen.queryByText('DASHBOARD')).toBeNull();
  });

  it('sends a logged-out visitor to the login page', async () => {
    renderAt('/', null);
    expect(await screen.findByText('LOGIN PAGE')).toBeTruthy();
    expect(screen.queryByText('DASHBOARD')).toBeNull();
  });

  it('shows the page to a logged-in user', async () => {
    renderAt('/', STAFF);
    expect(await screen.findByText('DASHBOARD')).toBeTruthy();
  });

  it('keeps staff out of owner-only pages', async () => {
    renderAt('/users', STAFF);
    expect(await screen.findByText(/owner access needed/i)).toBeTruthy();
    expect(screen.queryByText('USERS PAGE')).toBeNull();
  });

  it('lets the owner into owner-only pages', async () => {
    renderAt('/users', OWNER);
    expect(await screen.findByText('USERS PAGE')).toBeTruthy();
  });

  it('logs out and returns to the login page when the session expires', async () => {
    renderAt('/', OWNER);
    await screen.findByText('DASHBOARD');
    act(() => window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))); // what the API client fires on a 401
    expect(await screen.findByText('LOGIN PAGE')).toBeTruthy();
  });
});

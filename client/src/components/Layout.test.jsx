// @vitest-environment jsdom
/**
 * Header: owner-only links are hidden from staff, the signed-in user is shown,
 * and Sign out ends the session. (The server enforces roles too; this checks the UI.)
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from './Layout.jsx';
import ProductTable from './ProductTable.jsx';
import { AuthProvider } from '../hooks/useAuth.jsx';
import { FestivalProvider } from '../hooks/useFestival.jsx';
import { authApi } from '../api/auth.js';

vi.mock('../api/auth.js', () => ({
  authApi: { me: vi.fn(), login: vi.fn(), logout: vi.fn(), setup: vi.fn(), setupStatus: vi.fn() },
  usersApi: {},
}));

function renderLayoutAs(user) {
  authApi.me.mockResolvedValue({ data: user });
  return render(
    <MemoryRouter>
      <AuthProvider>
        <FestivalProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<p>PAGE</p>} />
            </Route>
          </Routes>
        </FestivalProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Layout navigation by role', () => {
  it('hides Import and Users from staff', async () => {
    renderLayoutAs({ _id: '2', name: 'Ravi', email: 'r@shop.in', role: 'staff' });
    await screen.findByText('Ravi');
    expect(screen.getByRole('link', { name: /sales/i })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /import/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /users/i })).toBeNull();
  });

  it('shows Import and Users to the owner', async () => {
    renderLayoutAs({ _id: '1', name: 'Asha', email: 'a@shop.in', role: 'owner' });
    await screen.findByText('Asha');
    expect(screen.getByRole('link', { name: /import/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /users/i })).toBeTruthy();
  });

  it('signs out from the header', async () => {
    authApi.logout.mockResolvedValue({ data: null });
    renderLayoutAs({ _id: '1', name: 'Asha', email: 'a@shop.in', role: 'owner' });
    fireEvent.click(await screen.findByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(authApi.logout).toHaveBeenCalledTimes(1));
  });
});

describe('ProductTable edit controls', () => {
  const products = [
    { _id: 'p1', name: 'Tata Salt 1kg', skuCode: 'STP-SALT', category: 'Staples', unit: 'kg', currentStock: 10, costPrice: 25, sellingPrice: 28, leadTimeDays: 3, forecast: { status: 'HEALTHY', daysOfStock: 5 } },
  ];

  it('shows edit and delete buttons for owners', () => {
    render(<ProductTable products={products} onEdit={() => {}} onDelete={() => {}} canEdit />);
    expect(screen.getByRole('button', { name: /edit tata salt/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /delete tata salt/i })).toBeTruthy();
  });

  it('hides them for staff', () => {
    render(<ProductTable products={products} onEdit={() => {}} onDelete={() => {}} canEdit={false} />);
    expect(screen.queryByRole('button', { name: /edit/i })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: /actions/i })).toBeNull();
  });
});

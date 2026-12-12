// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChangePasswordModal from './ChangePasswordModal.jsx';
import { authApi } from '../api/auth.js';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../api/auth.js', () => ({
  authApi: { changePassword: vi.fn() },
  usersApi: {},
}));
vi.mock('../hooks/useToast.jsx', () => ({
  useToast: () => toast,
}));
vi.mock('./Modal.jsx', () => ({
  default: ({ open, title, children }) => (open ? <div role="dialog" aria-label={title}>{children}</div> : null),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderModal() {
  return render(<ChangePasswordModal open onClose={vi.fn()} />);
}

describe('ChangePasswordModal', () => {
  it('shows an error for mismatched confirmation without calling the API', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old-password' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password-123' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'different-password' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    });

    expect(screen.getByText('Passwords do not match')).toBeTruthy();
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it('submits the current and new password values', async () => {
    authApi.changePassword.mockResolvedValue({});
    renderModal();
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old-password' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password-123' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-password-123' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    });

    expect(authApi.changePassword).toHaveBeenCalledWith({
      currentPassword: 'old-password',
      newPassword: 'new-password-123',
    });
  });

  it('shows the server wrong-password error to the user', async () => {
    authApi.changePassword.mockRejectedValue({
      code: 'WRONG_PASSWORD',
      message: 'Current password is incorrect',
      details: [],
    });
    renderModal();
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'wrong-password' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-password-123' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-password-123' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    });

    expect(toast.error).toHaveBeenCalledWith('Current password is incorrect');
  });
});

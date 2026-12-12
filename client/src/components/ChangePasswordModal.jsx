import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import Modal from './Modal.jsx';
import { authApi } from '../api/auth.js';
import { fieldErrorsFrom } from '../api/client.js';
import { useToast } from '../hooks/useToast.jsx';

const EMPTY_FORM = { currentPassword: '', newPassword: '', confirmNewPassword: '' };

export default function ChangePasswordModal({ open, onClose }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.newPassword.length < 8) nextErrors.newPassword = 'Password must be at least 8 characters';
    if (form.confirmNewPassword !== form.newPassword) nextErrors.confirmNewPassword = 'Passwords do not match';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      await authApi.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Password changed. Other devices were signed out.');
      setForm(EMPTY_FORM);
      setErrors({});
      onClose();
    } catch (error) {
      setErrors(fieldErrorsFrom(error));
      if (!error.details?.length) toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  function handleClose() {
    setForm(EMPTY_FORM);
    setErrors({});
    onClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Change password" maxWidth="max-w-sm">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {[
          ['currentPassword', 'Current password'],
          ['newPassword', 'New password'],
          ['confirmNewPassword', 'Confirm new password'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="label" htmlFor={`change-password-${key}`}>{label}</label>
            <input
              id={`change-password-${key}`}
              type="password"
              className="input"
              value={form[key]}
              onChange={set(key)}
              autoComplete={key === 'currentPassword' ? 'current-password' : 'new-password'}
            />
            {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
          </div>
        ))}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={handleClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Change password
          </button>
        </div>
      </form>
    </Modal>
  );
}

import { useState } from 'react';
import { KeyRound, LoaderCircle, Trash2, UserPlus } from 'lucide-react';
import Modal from '../components/Modal.jsx';
import { ErrorState, Spinner } from '../components/Feedback.jsx';
import { usersApi } from '../api/auth.js';
import { fieldErrorsFrom } from '../api/client.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../hooks/useToast.jsx';

const EMPTY = { name: '', email: '', password: '', role: 'staff' };

/** Owner-only: see accounts, add staff, remove accounts. */
export default function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useAsync(() => usersApi.list(), []);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetErrors, setResetErrors] = useState({});
  const [resetSaving, setResetSaving] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleCreate(e) {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    try {
      await usersApi.create(form);
      toast.success(`${form.name} can now sign in as ${form.role}`);
      setForm(EMPTY);
      reload();
    } catch (err) {
      setErrors(fieldErrorsFrom(err));
      if (!err.details?.length) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    try {
      await usersApi.remove(deleting._id);
      toast.success(`${deleting.name}'s account was removed`);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(null);
    }
  }

  async function confirmResetPassword(event) {
    event.preventDefault();
    setResetErrors({});
    setResetSaving(true);
    try {
      await usersApi.resetPassword(resetting._id, newPassword);
      toast.success(`${resetting.name}'s password was reset. They'll need to sign in again.`);
      setResetting(null);
      setNewPassword('');
    } catch (err) {
      setResetErrors(fieldErrorsFrom(err));
      if (!err.details?.length) toast.error(err.message);
    } finally {
      setResetSaving(false);
    }
  }

  function closeResetPassword() {
    setResetting(null);
    setNewPassword('');
    setResetErrors({});
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-slate-500">Owners can do everything. Staff can view stock, log sales and mark deliveries.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card">
          {error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : !data ? (
            <Spinner />
          ) : (
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Name</th>
                  <th className="th">Email</th>
                  <th className="th">Role</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((u) => (
                  <tr key={u._id}>
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700" aria-hidden="true">
                          {u.name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('')}
                        </span>
                        <div className="font-medium">
                          {u.name} {u._id === me._id && <span className="text-xs font-normal text-slate-400">(you)</span>}
                        </div>
                      </div>
                    </td>
                    <td className="td text-slate-600">{u.email}</td>
                    <td className="td">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${u.role === 'owner' ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-600'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="td text-right">
                      {u._id !== me._id && (
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => {
                              setResetting(u);
                              setResetErrors({});
                            }}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            aria-label={`Reset password for ${u.name}`}
                          >
                            <KeyRound className="size-4" />
                          </button>
                          <button onClick={() => setDeleting(u)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${u.name}`}>
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <form onSubmit={handleCreate} noValidate className="card space-y-3 p-5">
          <h2 className="font-semibold">Add an account</h2>
          <p className="text-xs text-slate-500">Staff can log sales but cannot edit products.</p>
          {[
            ['name', 'Name', 'text', 'off'],
            ['email', 'Email', 'email', 'off'],
            ['password', 'Temporary password', 'password', 'new-password'],
          ].map(([key, label, type, autoComplete]) => (
            <div key={key}>
              <label className="label" htmlFor={`u-${key}`}>{label}</label>
              <input id={`u-${key}`} type={type} className="input" value={form[key]} onChange={set(key)} autoComplete={autoComplete} />
              {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
            </div>
          ))}
          <div>
            <label className="label" htmlFor="u-role">Role</label>
            <select id="u-role" className="input" value={form.role} onChange={set('role')}>
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Add account
          </button>
        </form>
      </div>

      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Remove account?" maxWidth="max-w-sm">
        <p className="text-sm text-slate-600">
          <strong>{deleting?.name}</strong> will no longer be able to sign in. Their past sales stay in the records.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setDeleting(null)}>Cancel</button>
          <button className="btn-danger" onClick={confirmDelete}>Remove</button>
        </div>
      </Modal>

      <Modal open={Boolean(resetting)} onClose={closeResetPassword} title="Reset password" maxWidth="max-w-sm">
        <form onSubmit={confirmResetPassword} noValidate className="space-y-4">
          <div>
            <label className="label" htmlFor="reset-new-password">New password</label>
            <input
              id="reset-new-password"
              type="password"
              className="input"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
            {resetErrors.newPassword && <p className="mt-1 text-xs text-red-600">{resetErrors.newPassword}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeResetPassword}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={resetSaving}>
              {resetSaving && <LoaderCircle className="size-4 animate-spin" />}
              Reset password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

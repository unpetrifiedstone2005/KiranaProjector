import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CircleCheck, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react';
import AuthCard from '../components/AuthCard.jsx';
import { authApi } from '../api/auth.js';
import { fieldErrorsFrom } from '../api/client.js';

/**
 * Opened from the emailed link: /reset-password?token=<64 hex chars>.
 * Sets a new password; the server signs out every existing session, so the user
 * then signs in again with the new password.
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(/^[a-f0-9]{64}$/.test(token) ? 'form' : 'invalid'); // form | done | invalid
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    const errs = {};
    if (form.password.length < 8) errs.password = 'Password must be at least 8 characters';
    if (form.confirm !== form.password) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      await authApi.resetPassword(token, form.password);
      setStatus('done');
    } catch (err) {
      if (err.code === 'INVALID_OR_EXPIRED_TOKEN') return setStatus('invalid');
      const fields = fieldErrorsFrom(err);
      if (fields.token) return setStatus('invalid');
      setErrors({ password: fields.newPassword });
      if (!fields.newPassword) setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'invalid') {
    return (
      <AuthCard>
        <div className="flex items-center gap-2">
          <TriangleAlert className="size-5 text-amber-600" />
          <h1 className="text-lg font-semibold">Link expired</h1>
        </div>
        <p className="text-sm text-slate-600" role="alert">
          This link is invalid or has expired. Reset links work once and only for 30 minutes.
        </p>
        <Link to="/forgot-password" className="btn-primary w-full">Request a new link</Link>
        <p className="text-center text-sm">
          <Link to="/login" className="font-medium text-brand-600 hover:underline">Back to sign in</Link>
        </p>
      </AuthCard>
    );
  }

  if (status === 'done') {
    return (
      <AuthCard>
        <div className="flex items-center gap-2">
          <CircleCheck className="size-5 text-brand-600" />
          <h1 className="text-lg font-semibold">Password updated</h1>
        </div>
        <p className="text-sm text-slate-600" role="status">
          Password updated. You can now sign in. Any devices that were signed in have been signed out.
        </p>
        <Link to="/login" className="btn-primary w-full">Go to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold">Choose a new password</h1>
          <p className="text-sm text-slate-500">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="reset-password">New password</label>
          <input id="reset-password" type="password" className="input" value={form.password} onChange={set('password')} autoComplete="new-password" autoFocus />
          {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
        </div>
        <div>
          <label className="label" htmlFor="reset-confirm">Confirm new password</label>
          <input id="reset-confirm" type="password" className="input" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
          {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm}</p>}
        </div>
        {message && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{message}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Set new password
        </button>
      </form>
    </AuthCard>
  );
}

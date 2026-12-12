import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LoaderCircle, LogIn, Store, UserPlus } from 'lucide-react';
import { authApi } from '../api/auth.js';
import { fieldErrorsFrom } from '../api/client.js';
import { useAuth } from '../hooks/useAuth.jsx';

/**
 * Login page. On a brand-new database (no users yet) it becomes the first-run
 * setup form that creates the owner account.
 */
export default function LoginPage() {
  const { user, login, setup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [needsSetup, setNeedsSetup] = useState(null); // null = still asking the server
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authApi
      .setupStatus()
      .then((res) => setNeedsSetup(res.data.needsSetup))
      .catch(() => setNeedsSetup(false));
  }, []);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors({});
    setMessage('');
    setBusy(true);
    try {
      if (needsSetup) await setup(form);
      else await login(form.email, form.password);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setErrors(fieldErrorsFrom(err));
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Store className="size-5" />
          </span>
          <span className="text-xl font-semibold tracking-tight">
            Kirana<span className="text-brand-600">Projector</span>
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="card space-y-4 p-6">
          <div>
            <h1 className="text-lg font-semibold">{needsSetup ? 'Set up your shop' : 'Sign in'}</h1>
            <p className="text-sm text-slate-500">
              {needsSetup ? 'Create the owner account. You can add staff accounts later.' : 'Welcome back. Sign in to your shop.'}
            </p>
          </div>

          {needsSetup && (
            <div>
              <label className="label" htmlFor="name">Your name</label>
              <input id="name" className="input" value={form.name} onChange={set('name')} autoComplete="name" />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={form.email} onChange={set('email')} autoComplete="email" autoFocus />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              value={form.password}
              onChange={set('password')}
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
            />
            {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
          </div>

          {message && !Object.keys(errors).length && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{message}</p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={busy || needsSetup === null}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : needsSetup ? <UserPlus className="size-4" /> : <LogIn className="size-4" />}
            {needsSetup ? 'Create owner account' : 'Sign in'}
          </button>

          {import.meta.env.DEV && !needsSetup && (
            <p className="text-center text-xs text-slate-500">
              Demo (after <code>npm run seed</code>): owner@kiranaprojector.local / owner12345 · staff@kiranaprojector.local / staff12345
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

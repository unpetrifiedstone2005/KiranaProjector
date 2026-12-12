import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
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
  const [mode, setMode] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authApi
      .setupStatus()
      .then((res) => {
        setNeedsSetup(res.data.needsSetup);
        setMode(res.data.needsSetup ? 'setup' : 'signin');
      })
      .catch(() => {
        setNeedsSetup(false);
        setMode('signin');
      });
  }, []);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrors({});
    setMessage('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors({});
    setMessage('');
    if (mode === 'setup' && !needsSetup) return;
    setBusy(true);
    try {
      if (mode === 'setup') await setup(form);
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

        <div className="card space-y-4 p-6">
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Login mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition ${
                mode === 'signin' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'setup'}
              onClick={() => switchMode('setup')}
              className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition ${
                mode === 'setup' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Set up shop
            </button>
          </div>

          {mode === 'setup' && !needsSetup ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                This shop is already set up. Ask the owner to create an account for you on the Users page.
              </p>
              <button type="button" className="btn-secondary w-full" onClick={() => switchMode('signin')}>
                Sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <h1 className="text-lg font-semibold">{mode === 'setup' ? 'Set up your shop' : 'Sign in'}</h1>
                <p className="text-sm text-slate-500">
                  {mode === 'setup' ? 'Create the owner account. You can add staff accounts later.' : 'Welcome back. Sign in to your shop.'}
                </p>
              </div>

              {mode === 'setup' && (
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
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                />
                {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
                {mode === 'signin' && (
                  <p className="mt-1.5 text-right text-xs">
                    <Link to="/forgot-password" className="font-medium text-brand-600 hover:underline">
                      Forgot password?
                    </Link>
                  </p>
                )}
              </div>

              {message && !Object.keys(errors).length && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{message}</p>
              )}

              <button type="submit" className="btn-primary w-full" disabled={busy || mode === null}>
                {busy ? <LoaderCircle className="size-4 animate-spin" /> : mode === 'setup' ? <UserPlus className="size-4" /> : <LogIn className="size-4" />}
                {mode === 'setup' ? 'Create owner account' : 'Sign in'}
              </button>

              {import.meta.env.DEV && mode === 'signin' && !needsSetup && (
                <p className="text-center text-xs text-slate-500">
                  Demo (after <code>npm run seed</code>): owner@kiranaprojector.local / owner12345 · staff@kiranaprojector.local / staff12345
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

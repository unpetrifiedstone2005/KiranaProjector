import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, LoaderCircle, Mail, MailCheck } from 'lucide-react';
import AuthCard from '../components/AuthCard.jsx';
import { authApi } from '../api/auth.js';
import { fieldErrorsFrom } from '../api/client.js';

/**
 * Logged-out "Forgot password?" page. The server always gives the same answer, whether or
 * not the email has an account, so this page never reveals who is registered.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setSentMessage(res.data.message);
    } catch (err) {
      setError(fieldErrorsFrom(err).email ?? err.message); // invalid email, or too many requests
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard>
      {sentMessage ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <MailCheck className="size-5 text-brand-600" />
            <h1 className="text-lg font-semibold">Check your email</h1>
          </div>
          <p className="text-sm text-slate-600" role="status">{sentMessage}</p>
          <p className="text-sm text-slate-500">The link works once and expires in 30 minutes.</p>
          {import.meta.env.DEV && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Dev mode: without SMTP settings, the reset link is printed in the server terminal.
            </p>
          )}
          <Link to="/login" className="btn-secondary w-full">
            <ArrowLeft className="size-4" /> Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <h1 className="text-lg font-semibold">Forgot your password?</h1>
            <p className="text-sm text-slate-500">Enter your account's email and we'll send you a link to choose a new one.</p>
          </div>
          <div>
            <label className="label" htmlFor="forgot-email">Email</label>
            <input
              id="forgot-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
            />
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy || !email.trim()}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Mail className="size-4" />} Send reset link
          </button>
          <p className="text-center text-sm">
            <Link to="/login" className="font-medium text-brand-600 hover:underline">Back to sign in</Link>
          </p>
        </form>
      )}
    </AuthCard>
  );
}

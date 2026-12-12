import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { Spinner } from './Feedback.jsx';

/**
 * Route guard. Not logged in → login page (remembering where you were going).
 * Logged in but the wrong role → a "not allowed" message.
 *
 * This only hides screens. The real protection is on the server, which checks the
 * login and role on every request; the UI can always be bypassed.
 */
export default function RequireAuth({ roles, children }) {
  const { user, checking } = useAuth();
  const location = useLocation();

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Checking your session..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 p-8 text-center">
        <ShieldAlert className="size-8 text-amber-500" />
        <p className="font-medium">Owner access needed</p>
        <p className="text-sm text-slate-500">You're signed in as staff. Ask the shop owner if you need this page.</p>
      </div>
    );
  }
  return children;
}

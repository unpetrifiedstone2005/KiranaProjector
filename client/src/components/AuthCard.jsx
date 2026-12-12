import { Store } from 'lucide-react';

/**
 * The centred logo + card layout shared by the logged-out pages
 * (forgot password, reset password). Matches the login page.
 */
export default function AuthCard({ children }) {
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
        <div className="card space-y-4 p-6">{children}</div>
      </div>
    </div>
  );
}

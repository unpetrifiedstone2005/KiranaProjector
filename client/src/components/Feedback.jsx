import { CircleAlert, LoaderCircle, PackageX, RefreshCw } from 'lucide-react';

/** Shared loading / error / empty states, so every page handles them the same way. */

export function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500" role="status">
      <LoaderCircle className="size-4 animate-spin" />
      {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center" role="alert">
      <CircleAlert className="size-8 text-red-500" />
      <p className="max-w-md text-sm text-slate-600">{error?.message ?? 'Something went wrong.'}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary">
          <RefreshCw className="size-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <PackageX className="size-8 text-slate-400" />
      <p className="font-medium text-slate-700">{title}</p>
      {message && <p className="max-w-sm text-sm text-slate-500">{message}</p>}
      {action}
    </div>
  );
}

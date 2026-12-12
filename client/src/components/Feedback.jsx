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

export function Skeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="card animate-pulse space-y-4">
            <div className="h-4 w-2/5 rounded bg-slate-200" />
            <div className="h-8 w-3/5 rounded bg-slate-200" />
            <div className="h-3 w-4/5 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="card animate-pulse overflow-hidden p-0">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="h-5 w-1/3 rounded bg-slate-200" />
          <div className="mt-2 h-3 w-2/3 rounded bg-slate-100" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="grid grid-cols-3 gap-4 px-5 py-4 sm:grid-cols-5">
              <div className="h-4 rounded bg-slate-200" />
              <div className="h-4 rounded bg-slate-100" />
              <div className="h-4 rounded bg-slate-100" />
              <div className="hidden h-4 rounded bg-slate-100 sm:block" />
              <div className="hidden h-4 rounded bg-slate-100 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-4 py-14 text-center" role="alert">
      <span className="flex size-14 items-center justify-center rounded-full bg-red-50">
        <CircleAlert className="size-7 text-red-500" />
      </span>
      <p className="max-w-md text-base font-medium text-slate-700">{error?.message ?? 'Something went wrong.'}</p>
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
    <div className="flex flex-col items-center gap-4 py-14 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-slate-100">
        <PackageX className="size-7 text-slate-500" />
      </span>
      <p className="text-lg font-semibold text-slate-700">{title}</p>
      {message && <p className="max-w-sm text-sm leading-relaxed text-slate-500">{message}</p>}
      {action}
    </div>
  );
}

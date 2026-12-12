import { useSyncExternalStore } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatDays, formatINR } from '../utils/format.js';

const MD_QUERY = '(min-width: 768px)';

function subscribeToMdBreakpoint(callback) {
  if (typeof window.matchMedia !== 'function') {
    window.addEventListener('resize', callback);
    return () => window.removeEventListener('resize', callback);
  }
  const mediaQuery = window.matchMedia(MD_QUERY);
  mediaQuery.addEventListener('change', callback);
  return () => mediaQuery.removeEventListener('change', callback);
}

function getMdSnapshot() {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(MD_QUERY).matches
    : window.innerWidth >= 768;
}

export default function ProductTable({ products, onEdit, onDelete, canEdit = true }) {
  const isMdUp = useSyncExternalStore(subscribeToMdBreakpoint, getMdSnapshot, () => true);

  return (
    <>
      <div className="space-y-3 p-3 md:hidden">
        {products.map((p) => (
          <article key={p._id} className="card space-y-4 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-800">
                  {p.name}
                  {p.isSeasonal && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 uppercase">Seasonal</span>}
                </p>
                <p className="text-xs text-slate-500">{p.skuCode}</p>
              </div>
              <StatusBadge status={p.forecast?.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Category</dt>
                <dd className="mt-0.5 text-slate-600">{p.category}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Stock</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{p.currentStock} <span className="text-slate-400">{p.unit}</span></dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Cost / MRP</dt>
                <dd className="mt-0.5 tabular-nums">{formatINR(p.costPrice)} / {formatINR(p.sellingPrice)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Lead time</dt>
                <dd className="mt-0.5 tabular-nums">{p.leadTimeDays} d</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Days left</dt>
                <dd className="mt-0.5 tabular-nums">{formatDays(p.forecast?.daysOfStock)}</dd>
              </div>
            </dl>
            {canEdit && !isMdUp && (
              <div className="flex justify-end gap-1 border-t border-slate-100 pt-3">
                <button onClick={() => onEdit(p)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Edit ${p.name}`}>
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => onDelete(p)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${p.name}`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="th">Product</th>
            <th className="th">Category</th>
            <th className="th text-right">Stock</th>
            <th className="th text-right">Cost / MRP</th>
            <th className="th text-right">Lead time</th>
            <th className="th text-right">Days left</th>
            <th className="th">Status</th>
            {canEdit && <th className="th text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {products.map((p) => (
            <tr key={p._id} className="hover:bg-slate-50/60">
              <td className="td">
                <p className="font-medium text-slate-800">
                  {p.name}
                  {p.isSeasonal && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 uppercase">Seasonal</span>}
                </p>
                <p className="text-xs text-slate-500">{p.skuCode}</p>
              </td>
              <td className="td text-slate-600">{p.category}</td>
              <td className="td text-right tabular-nums">
                {p.currentStock} <span className="text-slate-400">{p.unit}</span>
              </td>
              <td className="td text-right tabular-nums">
                {formatINR(p.costPrice)} <span className="text-slate-400">/</span> {formatINR(p.sellingPrice)}
              </td>
              <td className="td text-right tabular-nums">{p.leadTimeDays} d</td>
              <td className="td text-right tabular-nums">{formatDays(p.forecast?.daysOfStock)}</td>
              <td className="td">
                <StatusBadge status={p.forecast?.status} />
              </td>
              {canEdit && (
                <td className="td text-right">
                  {isMdUp && (
                    <div className="flex justify-end gap-1">
                      <button onClick={() => onEdit(p)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Edit ${p.name}`}>
                        <Pencil className="size-4" />
                      </button>
                      <button onClick={() => onDelete(p)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${p.name}`}>
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

import { useState, useSyncExternalStore } from 'react';
import { LoaderCircle, PackageCheck } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { EmptyState } from './Feedback.jsx';
import { productsApi } from '../api/products.js';
import { useToast } from '../hooks/useToast.jsx';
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

/**
 * Reorder recommendations, already sorted by urgency on the server.
 * "Mark Restocked" adds the recommended quantity to stock, then asks the parent to
 * refresh (KPIs, this table and the chart all depend on stock levels).
 */
export default function ReorderTable({ rows, onRestocked }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const isMdUp = useSyncExternalStore(subscribeToMdBreakpoint, getMdSnapshot, () => true);

  async function handleRestock(row) {
    setBusyId(row._id);
    try {
      const res = await productsApi.restock(row._id); // server uses its recommended quantity
      toast.success(`${row.name}: +${res.meta.restockedQty} ${row.unit} added to stock`);
      onRestocked();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!rows.length) {
    return <EmptyState title="Nothing to reorder" message="Every SKU has enough stock to cover its supplier lead time." />;
  }

  return (
    <>
      <div className="space-y-3 p-3 md:hidden">
        {rows.map((r) => (
          <article key={r._id} className="card space-y-4 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-800">{r.name}</p>
                <p className="text-xs text-slate-500">{r.skuCode}</p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500">In stock</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{r.currentStock} <span className="text-slate-400">{r.unit}</span></dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Days left</dt>
                <dd className={`mt-0.5 tabular-nums ${r.daysOfStock < r.leadTimeDays ? 'font-semibold text-red-600' : ''}`}>{formatDays(r.daysOfStock)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Lead time</dt>
                <dd className="mt-0.5 tabular-nums">{r.leadTimeDays} d</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">ROP</dt>
                <dd className="mt-0.5 tabular-nums">{r.reorderPoint}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Order qty</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{r.recommendedQty}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Est. cost</dt>
                <dd className="mt-0.5 tabular-nums">{formatINR(r.reorderCost)}</dd>
              </div>
            </dl>
            {!isMdUp && (
              <div className="border-t border-slate-100 pt-3">
                <button onClick={() => handleRestock(r)} disabled={busyId !== null} className="btn-secondary w-full py-1.5 text-xs">
                  {busyId === r._id ? <LoaderCircle className="size-3.5 animate-spin" /> : <PackageCheck className="size-3.5" />}
                  Mark Restocked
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
            <th className="th">Status</th>
            <th className="th text-right">In stock</th>
            <th className="th text-right" title="Days of stock remaining at forecast demand">Days left</th>
            <th className="th text-right" title="Supplier lead time">Lead time</th>
            <th className="th text-right" title="Reorder point = demand × lead time + safety stock">ROP</th>
            <th className="th text-right">Order qty</th>
            <th className="th text-right">Est. cost</th>
            <th className="th" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r._id} className="hover:bg-slate-50/60">
              <td className="td">
                <p className="font-medium text-slate-800">{r.name}</p>
                <p className="text-xs text-slate-500">{r.skuCode}</p>
              </td>
              <td className="td">
                <StatusBadge status={r.status} />
              </td>
              <td className="td text-right tabular-nums">
                {r.currentStock} <span className="text-slate-400">{r.unit}</span>
              </td>
              <td className={`td text-right tabular-nums ${r.daysOfStock < r.leadTimeDays ? 'font-semibold text-red-600' : ''}`}>
                {formatDays(r.daysOfStock)}
              </td>
              <td className="td text-right tabular-nums">{r.leadTimeDays} d</td>
              <td className="td text-right tabular-nums">{r.reorderPoint}</td>
              <td className="td text-right font-semibold tabular-nums">{r.recommendedQty}</td>
              <td className="td text-right tabular-nums">{formatINR(r.reorderCost)}</td>
              <td className="td text-right">
                {isMdUp && (
                  <button onClick={() => handleRestock(r)} disabled={busyId !== null} className="btn-secondary py-1.5 text-xs">
                    {busyId === r._id ? <LoaderCircle className="size-3.5 animate-spin" /> : <PackageCheck className="size-3.5" />}
                    Mark Restocked
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

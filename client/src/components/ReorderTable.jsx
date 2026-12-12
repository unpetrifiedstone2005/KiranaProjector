import { useState } from 'react';
import { LoaderCircle, PackageCheck } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { EmptyState } from './Feedback.jsx';
import { productsApi } from '../api/products.js';
import { useToast } from '../hooks/useToast.jsx';
import { formatDays, formatINR } from '../utils/format.js';

/**
 * Reorder recommendations, already sorted by urgency on the server.
 * "Mark Restocked" adds the recommended quantity to stock, then asks the parent to
 * refresh (KPIs, this table and the chart all depend on stock levels).
 */
export default function ReorderTable({ rows, onRestocked }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);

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
    <div className="overflow-x-auto">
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
                <button onClick={() => handleRestock(r)} disabled={busyId !== null} className="btn-secondary py-1.5 text-xs">
                  {busyId === r._id ? <LoaderCircle className="size-3.5 animate-spin" /> : <PackageCheck className="size-3.5" />}
                  Mark Restocked
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

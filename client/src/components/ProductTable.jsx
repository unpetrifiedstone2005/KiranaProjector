import { Pencil, Trash2 } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatDays, formatINR } from '../utils/format.js';

export default function ProductTable({ products, onEdit, onDelete, canEdit = true }) {
  return (
    <div className="overflow-x-auto">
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
                  <div className="flex justify-end gap-1">
                    <button onClick={() => onEdit(p)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Edit ${p.name}`}>
                      <Pencil className="size-4" />
                    </button>
                    <button onClick={() => onDelete(p)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${p.name}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

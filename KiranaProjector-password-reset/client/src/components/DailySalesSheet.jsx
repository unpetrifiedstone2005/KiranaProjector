import { useMemo, useState } from 'react';
import { LoaderCircle, Save, Search } from 'lucide-react';
import { salesApi } from '../api/sales.js';
import { useToast } from '../hooks/useToast.jsx';
import { formatINR, formatNumber, todayISO } from '../utils/format.js';

/**
 * Daily sales sheet: every product on one screen, type the day's quantities, save once.
 *
 * - Saves all-or-nothing (POST /api/sales/bulk). If a product doesn't have enough
 *   stock, the server rejects the whole sheet and that row is highlighted.
 * - Enter moves to the next quantity box, so the owner can work down the list
 *   from a notebook without touching the mouse.
 */
export default function DailySalesSheet({ products, onSaved }) {
  const toast = useToast();
  const [date, setDate] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [quantities, setQuantities] = useState({}); // productId → string from the input
  const [rowErrors, setRowErrors] = useState({}); // productId → message
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q) || p.skuCode.toLowerCase().includes(q)) : products;
  }, [products, search]);

  // Lines with a quantity entered (across ALL products, not just the filtered ones)
  const lines = products
    .map((p) => ({ product: p, qty: Number(quantities[p._id] || 0) }))
    .filter((l) => l.qty > 0);
  const totalUnits = lines.reduce((s, l) => s + l.qty, 0);
  const totalAmount = lines.reduce((s, l) => s + l.qty * l.product.sellingPrice, 0);

  function setQty(id, value) {
    setQuantities((q) => ({ ...q, [id]: value }));
    setRowErrors(({ [id]: _removed, ...rest }) => rest); // clear that row's error while typing
  }

  function focusNext(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = [...document.querySelectorAll('[data-sheet-qty]')];
    inputs[inputs.indexOf(e.currentTarget) + 1]?.focus();
  }

  function validate() {
    const errs = {};
    for (const { product, qty } of lines) {
      if (!Number.isInteger(qty)) errs[product._id] = 'Whole numbers only';
      else if (qty > product.currentStock) errs[product._id] = `Only ${product.currentStock} in stock`;
    }
    return errs;
  }

  async function handleSave() {
    setFormError('');
    if (!lines.length) return setFormError('Enter a quantity for at least one product.');
    if (!date || date > todayISO()) return setFormError('Pick a date that is today or earlier.');
    const errs = validate();
    setRowErrors(errs);
    if (Object.keys(errs).length) return setFormError('Fix the highlighted rows, then save again.');

    setSaving(true);
    try {
      const res = await salesApi.createBulk({ date, items: lines.map((l) => ({ productId: l.product._id, quantity: l.qty })) });
      toast.success(`Saved ${res.data.count} products · ${res.data.totalUnits} units · ${formatINR(res.data.totalAmount)}`);
      setQuantities({});
      onSaved();
    } catch (err) {
      // Server-side stock errors come back per product
      const byProduct = Object.fromEntries((err.details ?? []).filter((d) => d.productId).map((d) => [d.productId, d.message]));
      setRowErrors(byProduct);
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-5 py-4">
        <div className="mr-auto">
          <h2 className="font-semibold">Daily sales sheet</h2>
          <p className="text-xs text-slate-500">Type each product's quantity sold, then save the whole day at once. Enter jumps to the next row.</p>
        </div>
        <div>
          <label className="label" htmlFor="sheet-date">Date</label>
          <input id="sheet-date" type="date" className="input w-auto" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="relative w-56">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
          <input className="input pl-9" placeholder="Filter products..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter products" />
        </div>
      </div>

      <div className="max-h-[28rem] overflow-y-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr>
              <th className="th">Product</th>
              <th className="th text-right">In stock</th>
              <th className="th text-right">Price</th>
              <th className="th w-36 text-right">Qty sold</th>
              <th className="th text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((p) => {
              const qty = Number(quantities[p._id] || 0);
              // Live check while typing; server/save errors take priority
              const err = rowErrors[p._id] ?? (qty > p.currentStock ? `Only ${p.currentStock} in stock` : null);
              return (
                <tr key={p._id} className={err ? 'bg-red-50/60' : qty > 0 ? 'bg-brand-50/40' : ''}>
                  <td className="td">
                    <p className="font-medium text-slate-800">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.skuCode}</p>
                  </td>
                  <td className={`td text-right tabular-nums ${p.currentStock === 0 ? 'text-slate-400' : ''}`}>
                    {p.currentStock} <span className="text-slate-400">{p.unit}</span>
                  </td>
                  <td className="td text-right tabular-nums">{formatINR(p.sellingPrice)}</td>
                  <td className="td text-right">
                    <input
                      data-sheet-qty
                      type="number"
                      min="0"
                      step="1"
                      max={p.currentStock}
                      disabled={p.currentStock === 0}
                      value={quantities[p._id] ?? ''}
                      onChange={(e) => setQty(p._id, e.target.value)}
                      onKeyDown={focusNext}
                      placeholder="0"
                      aria-label={`Quantity sold of ${p.name}`}
                      className={`input w-24 text-right tabular-nums ${err ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : ''}`}
                    />
                    {err && <p className="mt-1 text-xs whitespace-normal text-red-600">{err}</p>}
                  </td>
                  <td className="td text-right tabular-nums">{qty > 0 ? formatINR(qty * p.sellingPrice) : <span className="text-slate-300">-</span>}</td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="td py-8 text-center text-slate-500">
                  No products match "{search}"
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-3">
        <p className="mr-auto text-sm text-slate-600">
          <strong>{lines.length}</strong> products · <strong>{formatNumber(totalUnits)}</strong> units · <strong>{formatINR(totalAmount)}</strong>
        </p>
        {formError && <p className="w-full text-sm text-red-600 sm:w-auto" role="alert">{formError}</p>}
        <button className="btn-secondary" onClick={() => { setQuantities({}); setRowErrors({}); setFormError(''); }} disabled={saving || !lines.length}>
          Clear
        </button>
        <button className="btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />} Save day's sales
        </button>
      </div>
    </div>
  );
}

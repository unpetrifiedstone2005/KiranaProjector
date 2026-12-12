import { useState } from 'react';
import { LoaderCircle, ShoppingCart } from 'lucide-react';
import { salesApi } from '../api/sales.js';
import { fieldErrorsFrom } from '../api/client.js';
import { useToast } from '../hooks/useToast.jsx';
import { todayISO } from '../utils/format.js';

/**
 * Logs a sale. The stock check here is only for instant feedback: the server does
 * the authoritative atomic check, since stock can change between page load and submit
 * (another counter or tab). A 409 INSUFFICIENT_STOCK lands under the quantity field.
 */
export default function SaleForm({ products, onLogged }) {
  const toast = useToast();
  const [form, setForm] = useState({ productId: '', quantity: '1', date: todayISO() });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const selected = products.find((p) => p._id === form.productId);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const qty = Number(form.quantity);
    const errs = {};
    if (!form.productId) errs.productId = 'Choose a product';
    if (!Number.isInteger(qty) || qty < 1) errs.quantity = 'Enter a whole number, at least 1';
    else if (selected && qty > selected.currentStock) errs.quantity = `Only ${selected.currentStock} ${selected.unit} in stock`;
    if (!form.date) errs.date = 'Pick a date';
    else if (form.date > todayISO()) errs.date = 'Date cannot be in the future';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const res = await salesApi.create({ productId: form.productId, quantity: qty, date: form.date });
      toast.success(`Sold ${qty} × ${res.data.product.name}. ${res.data.product.currentStock} left`);
      setForm((f) => ({ ...f, quantity: '1' })); // keep product and date for quick repeat entry
      onLogged();
    } catch (err) {
      setErrors(fieldErrorsFrom(err));
      if (!err.details?.length) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="card space-y-4 p-5">
      <div>
        <h2 className="font-semibold">Log a sale</h2>
        <p className="text-xs text-slate-500">Stock is deducted automatically</p>
      </div>

      <div>
        <label className="label" htmlFor="sale-product">Product</label>
        <select id="sale-product" className="input" value={form.productId} onChange={set('productId')}>
          <option value="">Select a product...</option>
          {products.map((p) => (
            <option key={p._id} value={p._id} disabled={p.currentStock === 0}>
              {p.name} ({p.currentStock} {p.unit} left)
            </option>
          ))}
        </select>
        {errors.productId && <p className="mt-1 text-xs text-red-600">{errors.productId}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="sale-qty">Quantity{selected && ` (${selected.unit})`}</label>
          <input id="sale-qty" className="input" type="number" min="1" step="1" max={selected?.currentStock} value={form.quantity} onChange={set('quantity')} />
          {errors.quantity && <p className="mt-1 text-xs text-red-600">{errors.quantity}</p>}
        </div>
        <div>
          <label className="label" htmlFor="sale-date">Date</label>
          <input id="sale-date" className="input" type="date" max={todayISO()} value={form.date} onChange={set('date')} />
          {errors.date && <p className="mt-1 text-xs text-red-600">{errors.date}</p>}
        </div>
      </div>

      <button type="submit" className="btn-primary w-full" disabled={saving}>
        {saving ? <LoaderCircle className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
        Log sale
      </button>
    </form>
  );
}

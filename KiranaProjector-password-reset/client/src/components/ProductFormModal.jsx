import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import Modal from './Modal.jsx';
import { productsApi } from '../api/products.js';
import { fieldErrorsFrom } from '../api/client.js';
import { useToast } from '../hooks/useToast.jsx';
import { CATEGORIES, UNITS } from '../utils/constants.js';

const EMPTY = {
  name: '',
  skuCode: '',
  category: CATEGORIES[0],
  unit: UNITS[2],
  currentStock: '0',
  costPrice: '',
  sellingPrice: '',
  leadTimeDays: '3',
  isSeasonal: false,
};

const NUMBER_FIELDS = ['currentStock', 'costPrice', 'sellingPrice', 'leadTimeDays'];

/**
 * Quick client-side checks for instant feedback. The server re-validates everything
 * (the client can always be bypassed), and its field errors are shown the same way.
 */
function validateLocally(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
  if (!/^[A-Za-z0-9-]{3,20}$/.test(f.skuCode.trim())) e.skuCode = '3-20 chars: letters, digits or hyphen';
  for (const k of NUMBER_FIELDS) {
    if (f[k] === '' || Number.isNaN(Number(f[k])) || Number(f[k]) < 0) e[k] = 'Enter a valid non-negative number';
  }
  if (!e.currentStock && !Number.isInteger(Number(f.currentStock))) e.currentStock = 'Must be a whole number';
  if (!e.leadTimeDays && (Number(f.leadTimeDays) < 1 || !Number.isInteger(Number(f.leadTimeDays)))) e.leadTimeDays = 'Whole number, at least 1';
  if (!e.costPrice && !e.sellingPrice && Number(f.sellingPrice) < Number(f.costPrice)) e.sellingPrice = 'Cannot be below cost price';
  return e;
}

function Field({ label, error, children, className = '' }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

/** Create (product = null) or edit (product = existing) in one form. */
export default function ProductFormModal({ open, product, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = Boolean(product);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Reset the form each time the modal opens, so a cancelled edit doesn't leave stale values
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      product
        ? { ...EMPTY, ...product, ...Object.fromEntries(NUMBER_FIELDS.map((k) => [k, String(product[k])])) }
        : EMPTY
    );
  }, [open, product]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const localErrors = validateLocally(form);
    setErrors(localErrors);
    if (Object.keys(localErrors).length) return;

    // Inputs hold strings; the API expects real numbers
    const payload = {
      name: form.name.trim(),
      skuCode: form.skuCode.trim().toUpperCase(),
      category: form.category,
      unit: form.unit,
      isSeasonal: form.isSeasonal,
      ...Object.fromEntries(NUMBER_FIELDS.map((k) => [k, Number(form[k])])),
    };

    setSaving(true);
    try {
      if (isEdit) await productsApi.update(product._id, payload);
      else await productsApi.create(payload);
      toast.success(`${payload.name} ${isEdit ? 'updated' : 'added'}`);
      onSaved();
    } catch (err) {
      setErrors(fieldErrorsFrom(err)); // e.g. duplicate skuCode → shown under the SKU field
      if (!err.details?.length) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit product' : 'Add product'}>
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-2 gap-4">
        <Field label="Product name" error={errors.name} className="col-span-2">
          <input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Tata Salt 1kg" autoFocus />
        </Field>
        <Field label="SKU code" error={errors.skuCode}>
          <input className="input uppercase" value={form.skuCode} onChange={set('skuCode')} placeholder="STP-SALT-1KG" />
        </Field>
        <Field label="Category" error={errors.category}>
          <select className="input" value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Current stock" error={errors.currentStock}>
          <input className="input" type="number" min="0" step="1" value={form.currentStock} onChange={set('currentStock')} />
        </Field>
        <Field label="Unit" error={errors.unit}>
          <select className="input" value={form.unit} onChange={set('unit')}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="Cost price (₹)" error={errors.costPrice}>
          <input className="input" type="number" min="0" step="0.01" value={form.costPrice} onChange={set('costPrice')} />
        </Field>
        <Field label="Selling price (₹)" error={errors.sellingPrice}>
          <input className="input" type="number" min="0" step="0.01" value={form.sellingPrice} onChange={set('sellingPrice')} />
        </Field>
        <Field label="Supplier lead time (days)" error={errors.leadTimeDays}>
          <input className="input" type="number" min="1" step="1" value={form.leadTimeDays} onChange={set('leadTimeDays')} />
        </Field>
        <div className="flex items-end pb-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-brand-600" checked={form.isSeasonal} onChange={set('isSeasonal')} />
            Seasonal item
          </label>
        </div>

        <div className="col-span-2 mt-2 flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            {isEdit ? 'Save changes' : 'Add product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

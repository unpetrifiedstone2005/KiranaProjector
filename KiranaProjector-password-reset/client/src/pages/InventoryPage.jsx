import { useState } from 'react';
import { LoaderCircle, Plus, Search } from 'lucide-react';
import ProductTable from '../components/ProductTable.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';
import Modal from '../components/Modal.jsx';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback.jsx';
import { productsApi } from '../api/products.js';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useFestival } from '../hooks/useFestival.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { CATEGORIES, STOCK_FILTERS } from '../utils/constants.js';

export default function InventoryPage() {
  const { festival } = useFestival();
  const toast = useToast();
  const { isOwner } = useAuth(); // staff see the list but can't change the catalogue

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [stockStatus, setStockStatus] = useState('');
  const debouncedSearch = useDebounce(search);

  // Modal state: editing = null → "add", a product → "edit"
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const { data, loading, error, reload } = useAsync(
    () => productsApi.list({ search: debouncedSearch, category, stockStatus, festival }),
    [debouncedSearch, category, stockStatus, festival]
  );
  const products = data?.data ?? [];
  const hasFilters = search || category || stockStatus;

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (p) => {
    setEditing(p);
    setFormOpen(true);
  };

  async function confirmDelete() {
    setDeleteBusy(true);
    try {
      const res = await productsApi.remove(deleting._id);
      toast.success(`${deleting.name} deleted (${res.data.deletedSales} sale records removed)`);
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inventory</h1>
          <p className="text-sm text-slate-500">Manage SKUs, prices and supplier lead times</p>
        </div>
        {isOwner && (
          <button onClick={openAdd} className="btn-primary">
            <Plus className="size-4" /> Add product
          </button>
        )}
      </div>

      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search by name or SKU code..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
          </div>
          <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select className="input w-auto" value={stockStatus} onChange={(e) => setStockStatus(e.target.value)} aria-label="Filter by stock status">
            <option value="">All stock levels</option>
            {STOCK_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          {loading && data && <LoaderCircle className="size-4 animate-spin self-center text-slate-400" />}
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <Spinner />
        ) : products.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No products match these filters' : 'No products yet'}
            message={hasFilters ? 'Try a different search or clear the filters.' : 'Add your first SKU, or run npm run seed for demo data.'}
            action={!hasFilters && isOwner && <button onClick={openAdd} className="btn-primary mt-2"><Plus className="size-4" /> Add product</button>}
          />
        ) : (
          <>
            <ProductTable products={products} onEdit={openEdit} onDelete={setDeleting} canEdit={isOwner} />
            <p className="border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">{products.length} products</p>
          </>
        )}
      </div>

      <ProductFormModal
        open={formOpen}
        product={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          reload();
        }}
      />

      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete product?" maxWidth="max-w-sm">
        <p className="text-sm text-slate-600">
          <strong>{deleting?.name}</strong> and its entire sales history will be permanently deleted. This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setDeleting(null)}>
            Cancel
          </button>
          <button className="btn-danger" onClick={confirmDelete} disabled={deleteBusy}>
            {deleteBusy && <LoaderCircle className="size-4 animate-spin" />} Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}

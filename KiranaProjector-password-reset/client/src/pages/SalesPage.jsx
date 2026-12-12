import { useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardList, ShoppingCart } from 'lucide-react';
import SaleForm from '../components/SaleForm.jsx';
import DailySalesSheet from '../components/DailySalesSheet.jsx';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback.jsx';
import { productsApi } from '../api/products.js';
import { salesApi } from '../api/sales.js';
import { useAsync } from '../hooks/useAsync.js';
import { formatDate, formatINR } from '../utils/format.js';

const PAGE_SIZE = 15;

export default function SalesPage() {
  const [mode, setMode] = useState('sheet'); // 'sheet' | 'single'
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0); // bumped after each sale so stock + history refetch

  const products = useAsync(() => productsApi.list(), [version]);
  const sales = useAsync(() => salesApi.list({ page, limit: PAGE_SIZE }), [page, version]);

  const onLogged = () => {
    setPage(1); // the new sale appears at the top of page 1
    setVersion((v) => v + 1);
  };

  const meta = sales.data?.meta;

  const productList = products.error ? (
    <div className="card">
      <ErrorState error={products.error} onRetry={products.reload} />
    </div>
  ) : !products.data ? (
    <div className="card">
      <Spinner />
    </div>
  ) : null;

  const recentSales = (
    <div className="card">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold">Recent sales</h2>
      </div>
      {sales.error ? (
        <ErrorState error={sales.error} onRetry={sales.reload} />
      ) : !sales.data ? (
        <Spinner />
      ) : sales.data.data.length === 0 ? (
        <EmptyState title="No sales logged yet" message="Enter sales using the daily sheet or the single-sale form." />
      ) : (
        <>
          <div className={`overflow-x-auto ${sales.loading ? 'opacity-60' : ''}`}>
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Date</th>
                  <th className="th">Product</th>
                  <th className="th text-right">Qty</th>
                  <th className="th text-right">Unit price</th>
                  <th className="th text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.data.data.map((s) => (
                  <tr key={s._id}>
                    <td className="td text-slate-600">{formatDate(s.date)}</td>
                    <td className="td">
                      {/* product can be null if it was deleted between requests */}
                      <p className="font-medium">{s.product?.name ?? 'Deleted product'}</p>
                      <p className="text-xs text-slate-500">{s.product?.skuCode}</p>
                    </td>
                    <td className="td text-right tabular-nums">
                      {s.quantity} <span className="text-slate-400">{s.product?.unit}</span>
                    </td>
                    <td className="td text-right tabular-nums">{formatINR(s.unitPrice)}</td>
                    <td className="td text-right font-medium tabular-nums">{formatINR(s.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
            <span>
              Page {meta.page} of {meta.totalPages} · {meta.total} sales
            </span>
            <div className="flex gap-1">
              <button className="btn-secondary px-2 py-1" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                <ChevronLeft className="size-4" />
              </button>
              <button className="btn-secondary px-2 py-1" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sales</h1>
          <p className="text-sm text-slate-500">Log daily sales. Every entry feeds the demand forecast.</p>
        </div>
        {/* Two ways to enter sales: the whole day at once, or one sale at a time */}
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5" role="tablist" aria-label="Sales entry mode">
          {[
            { id: 'sheet', label: 'Daily sheet', icon: ClipboardList },
            { id: 'single', label: 'Single sale', icon: ShoppingCart },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                mode === id ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'sheet' ? (
        <>
          {productList ?? <DailySalesSheet products={products.data.data} onSaved={onLogged} />}
          {recentSales}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div>{productList ?? <SaleForm products={products.data.data} onLogged={onLogged} />}</div>
          {recentSales}
        </div>
      )}
    </div>
  );
}

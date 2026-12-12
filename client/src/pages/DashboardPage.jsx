import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import KpiCards from '../components/KpiCards.jsx';
import ReorderTable from '../components/ReorderTable.jsx';
import ForecastChart from '../components/ForecastChart.jsx';
import { ErrorState, Spinner } from '../components/Feedback.jsx';
import { analyticsApi } from '../api/analytics.js';
import { productsApi } from '../api/products.js';
import { useAsync } from '../hooks/useAsync.js';
import { useFestival } from '../hooks/useFestival.jsx';

/**
 * Dashboard = KPI cards + reorder table + forecast chart.
 * They all depend on stock levels, so one `refreshKey` is bumped after a restock
 * and every section refetches together.
 */
export default function DashboardPage() {
  const { festival } = useFestival();
  const [refreshKey, setRefreshKey] = useState(0);
  const [chartProductId, setChartProductId] = useState(null);
  const refresh = () => setRefreshKey((k) => k + 1);

  // Three independent requests in parallel; the page waits for all of them
  const { data, loading, error, reload } = useAsync(async () => {
    const [summary, reorders, products] = await Promise.all([
      analyticsApi.summary(festival),
      analyticsApi.reorders(festival),
      productsApi.list(),
    ]);
    return { summary: summary.data, reorders: reorders.data, products: products.data };
  }, [festival, refreshKey]);

  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner label="Crunching your inventory..." />;

  // Default chart SKU: the most urgent reorder item, otherwise the first product
  const selectedId = chartProductId ?? data.reorders[0]?._id ?? data.products[0]?._id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500">
            {festival ? 'Festival mode is on: forecasts include the festive demand boost.' : 'Data-driven reorder recommendations from your sales history.'}
          </p>
        </div>
        <button onClick={refresh} className="btn-secondary" disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <KpiCards summary={data.summary} />

      <section className="card">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold">Reorder Recommendations</h2>
          <p className="text-xs text-slate-500">Most urgent first. Order qty covers supplier lead time + 1 week + safety stock.</p>
        </div>
        <ReorderTable rows={data.reorders} onRestocked={refresh} />
      </section>

      {data.products.length > 0 && (
        <ForecastChart products={data.products} productId={selectedId} onProductChange={setChartProductId} refreshKey={refreshKey} />
      )}
    </div>
  );
}

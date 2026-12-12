import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { analyticsApi } from '../api/analytics.js';
import { useAsync } from '../hooks/useAsync.js';
import { useFestival } from '../hooks/useFestival.jsx';
import { ErrorState, Spinner } from './Feedback.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatDate, formatDays, formatNumber } from '../utils/format.js';

/** A small labelled number explaining one input of the forecast. */
function Metric({ label, value, hint }) {
  return (
    <div title={hint}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/**
 * 14 days of actual sales (solid) + 7 days of forecast (dashed) on one date axis.
 * The server marks each point with either `actual` or `forecast`; the last actual
 * point also carries a forecast value so the two lines join.
 */
export default function ForecastChart({ products, productId, onProductChange, refreshKey }) {
  const { festival } = useFestival();
  const { data, loading, error, reload } = useAsync(
    () => (productId ? analyticsApi.forecast(productId, festival) : Promise.resolve(null)),
    [productId, festival, refreshKey]
  );

  const chart = data?.data;
  // "Today" = first forecast day, where the dashed line begins
  const todayPoint = chart?.series.find((p) => p.actual === null)?.date;

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="font-semibold">SKU Demand Forecast</h2>
          <p className="text-xs text-slate-500">Last 14 days of actual sales vs. next 7 days of forecast</p>
        </div>
        <select className="input w-auto min-w-64" value={productId ?? ''} onChange={(e) => onProductChange(e.target.value)} aria-label="Select SKU">
          {products.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="p-5">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !chart ? (
          <Spinner label="Loading forecast..." />
        ) : (
          <div className={loading ? 'opacity-60 transition' : 'transition'}>
            <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={chart.metrics.status} />
              </div>
              <Metric label="Avg demand / day" value={`${formatNumber(chart.metrics.avgDailyDemand)} ${chart.product.unit}`} hint="Mean of the 7-day forecast" />
              <Metric label="Weekend ratio" value={`${chart.metrics.weekendRatio}×`} hint="Avg weekend-day sales ÷ avg weekday sales (learned from history)" />
              <Metric label="Days of stock" value={formatDays(chart.metrics.daysOfStock)} hint="Current stock ÷ avg daily demand" />
              <Metric label="Safety stock" value={chart.metrics.safetyStock} hint="1.65 × σ × √lead time (≈95% service level)" />
              <Metric label="Reorder point" value={chart.metrics.reorderPoint} hint="Avg demand × lead time + safety stock" />
            </div>

            {chart.metrics.lowConfidence && (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Fewer than 7 days of history. Treat this forecast as a rough estimate.
              </p>
            )}

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart.series} margin={{ top: 22, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: '#64748b' }} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    labelFormatter={formatDate}
                    formatter={(value, name) => [`${formatNumber(value)} ${chart.product.unit}`, name]}
                    contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {todayPoint && <ReferenceLine x={todayPoint} stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'Today', fontSize: 11, fill: '#64748b', position: 'top' }} />}
                  <Line type="monotone" dataKey="actual" name="Actual sales" stroke="#187046" strokeWidth={2} dot={{ r: 2.5 }} connectNulls={false} />
                  <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#d97706" strokeWidth={2} strokeDasharray="6 4" dot={{ r: 2.5 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

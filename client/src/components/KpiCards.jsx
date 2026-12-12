import { Boxes, IndianRupee, PackageX, TriangleAlert } from 'lucide-react';
import { formatINR, formatNumber } from '../utils/format.js';

function Kpi({ icon: Icon, label, value, sub, tone }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    red: 'bg-red-100 text-red-600',
    sky: 'bg-sky-100 text-sky-600',
    brand: 'bg-brand-100 text-brand-700',
  };
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex size-9 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="size-4.5" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function KpiCards({ summary }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi icon={Boxes} tone="slate" label="Total SKUs" value={formatNumber(summary.totalSkus)} sub={`${summary.healthy} healthy`} />
      <Kpi
        icon={TriangleAlert}
        tone="red"
        label="Critical Stockout Alerts"
        value={summary.criticalStockouts}
        sub={`+ ${summary.reorderSoon} to reorder soon`}
      />
      <Kpi icon={PackageX} tone="sky" label="Overstocked Items" value={summary.overstocked} sub="Over 45 days of cover" />
      <Kpi
        icon={IndianRupee}
        tone="brand"
        label="Total Inventory Value"
        value={formatINR(summary.totalInventoryValue)}
        sub={`At cost · ${formatINR(summary.totalRetailValue)} at MRP`}
      />
    </div>
  );
}

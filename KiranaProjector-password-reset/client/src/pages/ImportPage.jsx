import CsvImportCard from '../components/CsvImportCard.jsx';
import { importsApi } from '../api/import.js';
import { downloadCsv, productsSampleCsv, salesSampleCsv } from '../utils/csvTemplates.js';
import { formatNumber } from '../utils/format.js';

const PRODUCT_COLUMNS = [
  { name: 'skuCode', required: true },
  { name: 'name', required: true },
  { name: 'category', required: true },
  { name: 'unit', required: true },
  { name: 'currentStock', required: true },
  { name: 'costPrice', required: true },
  { name: 'sellingPrice', required: true },
  { name: 'leadTimeDays', required: false },
  { name: 'isSeasonal', required: false },
];

const SALES_COLUMNS = [
  { name: 'date', required: true },
  { name: 'skuCode', required: true },
  { name: 'quantity', required: true },
  { name: 'unitPrice', required: false },
];

export default function ImportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Import data</h1>
        <p className="text-sm text-slate-500">
          Bring in a real shop's products and sales history from Excel or a billing app. Import products first, then sales.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CsvImportCard
          title="1. Products"
          description="New SKU codes are added; existing SKU codes are updated with the file's values."
          columns={PRODUCT_COLUMNS}
          notes="Category: Staples, Dairy, Snacks, Beverages or Personal Care. Unit: kg, L or pack (pcs/pkt/ltr also accepted). Prices may include ₹ and commas. Lead time defaults to 3 days."
          onDownloadSample={() => downloadCsv('kiranaiq-products-sample.csv', productsSampleCsv())}
          onImport={importsApi.products}
          renderResult={(r) => (
            <span>
              {r.rows} rows read · <strong>{r.created}</strong> new products · <strong>{r.updated}</strong> updated
            </span>
          )}
        />

        <CsvImportCard
          title="2. Sales history"
          description="Past daily sales that feed the forecast. Current stock is NOT changed by this import."
          columns={SALES_COLUMNS}
          notes="Dates as YYYY-MM-DD or DD-MM-YYYY. Several rows for the same SKU and day are added together. Re-uploading a file replaces those days instead of double-counting. The sample covers the last 30 days for the sample products."
          onDownloadSample={() => downloadCsv('kiranaiq-sales-sample.csv', salesSampleCsv())}
          onImport={importsApi.sales}
          renderResult={(r) => (
            <span>
              <strong>{r.salesImported}</strong> daily sales for <strong>{r.products}</strong> products ({formatNumber(r.totalUnits)} units, {r.from} → {r.to})
              {r.replaced > 0 && ` · ${r.replaced} existing days replaced`}
            </span>
          )}
        />
      </div>

      <div className="card px-5 py-4 text-sm text-slate-600">
        <p className="font-medium text-slate-800">How imports work</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Every row is checked first. If any row has a problem, nothing is imported and you get the line numbers to fix.</li>
          <li>Column names are flexible: <code>SKU</code>, <code>Qty</code>, <code>MRP</code>, <code>Bill Date</code> and similar headers are recognised.</li>
          <li>Try it: download both samples, import products, then sales. The three new SKUs appear on the Dashboard with live forecasts.</li>
        </ul>
      </div>
    </div>
  );
}

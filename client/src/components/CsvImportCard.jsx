import { useRef, useState } from 'react';
import { CircleCheck, Download, FileUp, LoaderCircle, X } from 'lucide-react';
import { useToast } from '../hooks/useToast.jsx';

const MAX_BYTES = 2 * 1024 * 1024; // matches the server's 2 MB limit

/**
 * Reusable "pick a CSV → import → show result or row errors" card.
 * The file is read in the browser (File.text()) and its text is sent to the API.
 */
export default function CsvImportCard({ title, description, columns, notes, onDownloadSample, onImport, renderResult, onImported }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null); // { name, text, rows }
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null); // { message, details[] }

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  async function handleFile(e) {
    const picked = e.target.files?.[0];
    setResult(null);
    setError(null);
    if (!picked) return setFile(null);
    if (picked.size > MAX_BYTES) {
      setFile(null);
      return setError({ message: 'File is larger than 2 MB. Split it into smaller files.', details: [] });
    }
    const text = await picked.text();
    const rows = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
    setFile({ name: picked.name, text, rows });
  }

  async function handleImport() {
    setBusy(true);
    setError(null);
    try {
      const res = await onImport(file.text);
      setResult(res.data);
      toast.success(`${title}: import complete`);
      onImported?.();
    } catch (err) {
      setError({ message: err.message, details: err.details ?? [] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex flex-col">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
      </div>

      <div className="flex-1 space-y-4 p-5">
        <div>
          <p className="label">Columns</p>
          <div className="flex flex-wrap gap-1.5">
            {columns.map(({ name, required }) => (
              <code key={name} className={`rounded px-1.5 py-0.5 text-xs ${required ? 'bg-slate-100 text-slate-800' : 'bg-slate-50 text-slate-500'}`}>
                {name}
                {!required && ' (optional)'}
              </code>
            ))}
          </div>
          {notes && <p className="mt-2 text-xs text-slate-500">{notes}</p>}
        </div>

        <button type="button" onClick={onDownloadSample} className="btn-secondary w-full text-xs">
          <Download className="size-3.5" /> Download sample CSV
        </button>

        {/* File picker */}
        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-300 px-4 py-5 text-center transition hover:border-brand-500 hover:bg-brand-50/40">
          <FileUp className="size-5 text-slate-400" />
          <span className="text-sm font-medium text-slate-700">{file ? file.name : 'Choose a .csv file'}</span>
          <span className="text-xs text-slate-500">{file ? `${file.rows} data rows` : 'Exported from Excel or your billing app'}</span>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFile} />
        </label>

        {file && (
          <div className="flex gap-2">
            <button onClick={handleImport} disabled={busy} className="btn-primary flex-1">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <FileUp className="size-4" />} Import {file.rows} rows
            </button>
            <button onClick={reset} disabled={busy} className="btn-secondary" aria-label="Clear file">
              <X className="size-4" />
            </button>
          </div>
        )}

        {result && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <p className="flex items-center gap-1.5 font-medium">
              <CircleCheck className="size-4" /> Imported successfully
            </p>
            <div className="mt-1 text-emerald-800">{renderResult(result)}</div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
            <p className="font-medium">{error.message}</p>
            {error.details.length > 0 && (
              <div className="mt-2 max-h-56 overflow-y-auto rounded border border-red-100 bg-white">
                <table className="min-w-full text-xs">
                  <thead className="sticky top-0 bg-red-50 text-left text-red-800">
                    <tr>
                      <th className="px-2 py-1.5">Line</th>
                      <th className="px-2 py-1.5">Column</th>
                      <th className="px-2 py-1.5">Problem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-50 text-slate-700">
                    {error.details.map((d, i) => (
                      <tr key={i}>
                        <td className="px-2 py-1 tabular-nums">{d.row ?? '-'}</td>
                        <td className="px-2 py-1 font-mono">{d.field}</td>
                        <td className="px-2 py-1">{d.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

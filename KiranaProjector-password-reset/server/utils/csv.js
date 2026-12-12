/**
 * Minimal RFC 4180 CSV parser (no dependency needed for this size of file).
 *
 * Handles: comma separators, "quoted, fields", escaped quotes (""), CRLF / LF line
 * endings, a UTF-8 byte-order mark (Excel adds one) and blank lines.
 * Billing apps and Excel both produce this format.
 */
export function parseCsv(text) {
  const input = String(text ?? '').replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'; // "" inside quotes = one literal quote
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1; // CRLF
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }

  // Last line (files often don't end with a newline)
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }

  // Drop completely empty lines
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/** "Selling Price" / "selling_price" / "SellingPrice" → "sellingprice" */
export const normalizeHeader = (h) => h.trim().toLowerCase().replace(/[\s_\-.]/g, '');

/**
 * Parses CSV into objects keyed by canonical field names.
 *
 * @param {string} text
 * @param {Record<string,string[]>} aliases  canonical field → accepted header spellings
 * @returns {{ records: object[], missing: string[], rowCount: number }}
 *   Each record carries `__row`: its line number in the file (header = line 1), for error messages.
 */
export function csvToRecords(text, aliases) {
  const [header = [], ...body] = parseCsv(text);
  const normalized = header.map(normalizeHeader);

  const columnOf = {};
  for (const [field, names] of Object.entries(aliases)) {
    const idx = normalized.findIndex((h) => names.includes(h));
    if (idx !== -1) columnOf[field] = idx;
  }

  const records = body.map((cells, i) => {
    const rec = { __row: i + 2 };
    for (const [field, idx] of Object.entries(columnOf)) rec[field] = (cells[idx] ?? '').trim();
    return rec;
  });

  const missing = Object.keys(aliases).filter((f) => !(f in columnOf));
  return { records, missing, rowCount: body.length };
}

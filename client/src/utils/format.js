// Intl formatters are relatively expensive to create, so build them once and reuse them.
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const formatINR = (n) => inr.format(n ?? 0); // ₹1,23,456 (Indian digit grouping)
export const formatNumber = (n) => num.format(n ?? 0);
// API dates are UTC-midnight "date-only" values, so format them in UTC to avoid an off-by-one day
export const formatDate = (iso) => shortDate.format(new Date(iso));
export const formatDays = (d) => (d === null || d === undefined ? '∞' : `${formatNumber(d)} d`);

/** Today's date in the store's timezone as YYYY-MM-DD (the format <input type="date"> uses). */
export const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

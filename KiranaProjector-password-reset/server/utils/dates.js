/**
 * Date helpers. Every "day" in KiranaIQ is a calendar date in the store's timezone,
 * stored as 00:00:00.000 UTC of that date (date-only semantics).
 *
 * Why not just use new Date()? At 01:00 IST it is still the previous day in UTC,
 * so a sale logged after midnight would land on the wrong day.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

export function toUTCDateOnly(d) {
  const date = d instanceof Date ? d : new Date(d);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Today's calendar date in the store's timezone, as a UTC-midnight Date. */
export function todayInStoreTZ(timeZone = process.env.STORE_TIMEZONE || 'Asia/Kolkata') {
  // The en-CA locale formats dates as YYYY-MM-DD
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${ymd}T00:00:00.000Z`);
}

export const addDays = (date, n) => new Date(date.getTime() + n * DAY_MS);

export const toISODate = (date) => date.toISOString().slice(0, 10);

export const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY_MS);

export const isWeekend = (date) => {
  const day = date.getUTCDay(); // dates are UTC-midnight, so the UTC weekday is the calendar weekday
  return day === 0 || day === 6;
};

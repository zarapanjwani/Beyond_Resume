const IST = 'Asia/Kolkata';

/** Current calendar month in IST as "YYYY-MM". The server clock is the source of truth. */
export function istMonth(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit' }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  return `${y}-${m}`;
}

/** Current calendar day in IST as "YYYY-MM-DD". Used for the daily credit allowance. */
export function istDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Next midnight IST as an ISO string (when the daily allowance resets). */
export function nextDailyResetDate(date: Date = new Date()): string {
  const [y, m, d] = istDate(date).split('-').map(Number) as [number, number, number];
  // 00:00 IST = 18:30 UTC of the previous day
  return new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0) - 5.5 * 3600_000).toISOString();
}

/** First instant of next month in IST, as an ISO string (for "next refill date"). */
export function nextRefillDate(date: Date = new Date()): string {
  const [y, m] = istMonth(date).split('-').map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  // 00:00 IST = 18:30 UTC of the previous day
  return new Date(Date.UTC(ny, nm - 1, 1, 0, 0, 0) - 5.5 * 3600_000).toISOString();
}

/** Current year (server date). Used for the graduation-year rule. */
export function currentYear(date: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric' }).format(date));
}

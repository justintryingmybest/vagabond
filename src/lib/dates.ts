/** Add whole days to an ISO date (YYYY-MM-DD), timezone-safe. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
}

/** Today as YYYY-MM-DD (UTC). */
export const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * The same calendar date in the first year it's on or after `today`, so a fork
 * of last summer's trip starts next summer instead of in the past.
 * Feb 29 falls back to Feb 28 in years without it.
 */
export function nextOccurrence(date: string, today = todayIso()): string {
  if (!isIsoDate(date) || date >= today) return date;
  const [, m, d] = date.split('-');
  for (let y = Number(today.slice(0, 4)); ; y++) {
    let next = `${y}-${m}-${d}`;
    if (!isIsoDate(next) || new Date(`${next}T12:00:00Z`).getUTCDate() !== Number(d)) next = `${y}-${m}-28`;
    if (next >= today) return next;
  }
}

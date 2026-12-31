/**
 * Trips in several parts: each area drawn on the Plan map is a leg with its
 * own run of days, in order (e.g. Lisbon for days 1 to 3, then the Algarve
 * for days 4 to 7). Pure functions shared by the Plan screen and proposals.
 */

/** Split `total` days across `n` legs as evenly as possible, earlier legs taking the extra days. Each leg gets at least one. */
export function splitDays(total: number, n: number): number[] {
  if (n <= 0) return [];
  const t = Math.max(total, n);
  const base = Math.floor(t / n);
  return Array.from({ length: n }, (_, i) => base + (i < t % n ? 1 : 0));
}

/**
 * Fit legs to a new trip length, keeping their proportions. Each leg keeps
 * at least one day, so the result can be longer than `total` when there are
 * more legs than days.
 */
export function fitDays(days: number[], total: number): number[] {
  const n = days.length;
  if (n === 0) return [];
  const t = Math.max(total, n);
  const sum = days.reduce((a, b) => a + b, 0) || n;
  const raw = days.map((d) => (d / sum) * t);
  const out = raw.map((r) => Math.max(1, Math.floor(r)));
  // Hand out what's left to the legs that lost the most to rounding.
  let left = t - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) out[order[k].i]++;
  for (let k = n - 1; left < 0 && k >= 0; k--) {
    const i = order[k].i;
    if (out[i] > 1) {
      out[i]--;
      left++;
    }
  }
  return out;
}

/** First and last day (1-based) of each leg. */
export function legRanges(days: number[]): { first: number; last: number }[] {
  let at = 1;
  return days.map((d) => {
    const r = { first: at, last: at + d - 1 };
    at += d;
    return r;
  });
}

/** Which leg a day (0-based) belongs to. Days past the end belong to the last leg. */
export function legOfDay(days: number[], dayIndex: number): number {
  let end = 0;
  for (let i = 0; i < days.length; i++) {
    end += days[i];
    if (dayIndex < end) return i;
  }
  return Math.max(0, days.length - 1);
}

/** "Days 1–3", or "Day 4" for a one-day leg. */
export function legDaysLabel(r: { first: number; last: number }): string {
  return r.first === r.last ? `Day ${r.first}` : `Days ${r.first}–${r.last}`;
}

/** Move the item at `from` one place up (-1) or down (+1). */
export function moveItem<T>(xs: T[], from: number, by: -1 | 1): T[] {
  const to = from + by;
  if (to < 0 || to >= xs.length) return xs;
  const out = [...xs];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

/**
 * Date math for the calendar picker. Pure functions on ISO dates
 * (YYYY-MM-DD), timezone-safe, shared by every date field in the app.
 */
import { addDays } from './dates.ts';

/** Longest trip the range picker allows. */
export const MAX_TRIP_DAYS = 21;

const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((noon(b).getTime() - noon(a).getTime()) / 86_400_000);
}

/** "2027-06" for an ISO date. */
export const monthOf = (iso: string) => iso.slice(0, 7);

/** Move a "YYYY-MM" month by n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/**
 * The month as weeks starting on Sunday. Days outside the month are null,
 * so every week has seven cells.
 */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const lead = noon(first).getUTCDay();
  const length = daysBetween(first, `${addMonths(month, 1)}-01`);
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export type DateRange = { start: string; end: string | null };

/**
 * What a tap on `date` does to a range being picked: the first tap sets the
 * first day, the second sets the last day. Tapping before the first day,
 * or after a full range is picked, starts over. Ranges longer than `maxDays`
 * are cut to `maxDays`.
 */
export function tapRange(range: DateRange | null, date: string, maxDays = MAX_TRIP_DAYS): DateRange {
  if (!range || range.end || date < range.start) return { start: date, end: null };
  const last = addDays(range.start, maxDays - 1);
  return { start: range.start, end: date > last ? last : date };
}

/** Number of days in a picked range, counting both ends. A half-picked range is one day. */
export const rangeDays = (r: DateRange) => (r.end ? daysBetween(r.start, r.end) + 1 : 1);

/** "June 2027" */
export function monthTitle(month: string): string {
  return noon(`${month}-01`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
}

/** "Sat, Jun 12" (adds the year when it isn't this year). */
export function shortDate(iso: string, today = new Date().toISOString().slice(0, 10)): string {
  return noon(iso).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(iso.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
  });
}

/** "Saturday, June 12, 2027", for screen readers. */
export function longDate(iso: string): string {
  return noon(iso).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/** "Wed, Feb 10 – Tue, Feb 16", with the year once at the end when it isn't this year. */
export function rangeLabel(start: string, end: string, today = new Date().toISOString().slice(0, 10)): string {
  const fmt = (iso: string) =>
    noon(iso).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const year = end.slice(0, 4) !== today.slice(0, 4) || start.slice(0, 4) !== end.slice(0, 4) ? `, ${end.slice(0, 4)}` : '';
  return start === end ? `${fmt(start)}${year}` : `${fmt(start)} – ${fmt(end)}${year}`;
}

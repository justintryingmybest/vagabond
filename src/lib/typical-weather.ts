/**
 * "Typical weather" for trips past the forecast window: what the same dates
 * were like in recent years. Pure functions; src/integrations/weather.ts
 * fetches the history from Open-Meteo's archive.
 */
import { addDays } from './dates.ts';

/** Past years to look at. */
export const TYPICAL_YEARS = 5;
/** Days either side of each date that count, so one odd day doesn't decide it. */
export const TYPICAL_WINDOW = 3;
/** A day with at least this much rain (mm) counts as wet. */
const WET_MM = 1;

/** The same calendar date `years` earlier (Feb 29 becomes Feb 28). */
export function yearsBefore(date: string, years: number): string {
  const y = Number(date.slice(0, 4)) - years;
  const md = date.slice(5) === '02-29' ? '02-28' : date.slice(5);
  return `${y}-${md}`;
}

/**
 * For each of the last `TYPICAL_YEARS` full years before `today`, the date
 * range to fetch: the trip's dates moved back to that year, widened by the
 * window.
 */
export function historyRanges(dates: string[], today: string): { yearsBack: number; start: string; end: string }[] {
  if (!dates.length) return [];
  const first = dates[0];
  const last = dates[dates.length - 1];
  // Archive data runs a few days behind, so start with the first year whose window has passed.
  let back = 1;
  while (addDays(yearsBefore(last, back), TYPICAL_WINDOW + 7) > today) back++;
  return Array.from({ length: TYPICAL_YEARS }, (_, i) => back + i).map((yearsBack) => ({
    yearsBack,
    start: addDays(yearsBefore(first, yearsBack), -TYPICAL_WINDOW),
    end: addDays(yearsBefore(last, yearsBack), TYPICAL_WINDOW),
  }));
}

export type HistoryDay = { date: string; highC: number | null; rainMm: number | null };

export type Typical = { date: string; highC: number; rainChance: number };

/**
 * Typical high and chance of rain for each trip date, from the days around
 * the same date in past years. Dates with no history are left out.
 */
export function typicalWeather(dates: string[], years: { yearsBack: number; days: HistoryDay[] }[]): Typical[] {
  const out: Typical[] = [];
  for (const date of dates) {
    const highs: number[] = [];
    let wet = 0;
    let rainDays = 0;
    for (const y of years) {
      const center = yearsBefore(date, y.yearsBack);
      const lo = addDays(center, -TYPICAL_WINDOW);
      const hi = addDays(center, TYPICAL_WINDOW);
      for (const d of y.days) {
        if (d.date < lo || d.date > hi) continue;
        if (typeof d.highC === 'number') highs.push(d.highC);
        if (typeof d.rainMm === 'number') {
          rainDays++;
          if (d.rainMm >= WET_MM) wet++;
        }
      }
    }
    if (!highs.length || !rainDays) continue;
    out.push({
      date,
      highC: Math.round(highs.reduce((a, b) => a + b, 0) / highs.length),
      rainChance: Math.round((wet / rainDays) * 100),
    });
  }
  return out;
}

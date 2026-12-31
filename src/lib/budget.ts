/**
 * The $ to $$$ budget on the Plan tab, and how well a suggested itinerary
 * fits it. Every number here is a rough estimate in US dollars per person:
 * there's no paid price source, so the UI always labels these as estimates.
 * Flights there and back aren't counted, since they depend on where people
 * leave from.
 */
import { convertCost } from './fx.ts';
import type { CostEstimate, Day, Interest, Stop } from './types.ts';

export type Budget = 1 | 2 | 3;
export const BUDGETS: Budget[] = [1, 2, 3];
export const DEFAULT_BUDGET: Budget = 2;

export const budgetSign = (b: Budget) => '$'.repeat(b);

export const BUDGET_NAME: Record<Budget, string> = { 1: 'Saver', 2: 'Mid-range', 3: 'Splurge' };

/** Per person, per day, in US cents: where $ ends and $$$ starts. */
const DAY_CAP: Record<1 | 2, number> = { 1: 120_00, 2: 250_00 };

/** "Under $120 a day each" etc., for the line under the scale. */
export function budgetRange(b: Budget): string {
  return b === 1 ? 'under $120 a day each' : b === 2 ? '$120–250 a day each' : 'over $250 a day each';
}

/** Which band a per-person day cost (US cents) falls in. */
export function tierOfDay(cents: number): Budget {
  return cents < DAY_CAP[1] ? 1 : cents < DAY_CAP[2] ? 2 : 3;
}

/** A place to stay's band, from its nightly price for the room (US cents). */
export function tierOfNight(cents: number): Budget {
  return cents < 120_00 ? 1 : cents < 220_00 ? 2 : 3;
}

/** A tour's band, from its price per person (US cents). */
export function tierOfTour(cents: number): Budget {
  return cents < 50_00 ? 1 : cents < 120_00 ? 2 : 3;
}

/**
 * How close a price band is to the traveler's budget: 1 when it matches,
 * lower the further off it is. Something with no known price fits anything.
 */
export function bandFit(level: number | undefined, b: Budget): number {
  if (!level) return 1;
  const off = Math.abs(Math.min(3, level) - b);
  return off === 0 ? 1 : off === 1 ? 0.4 : 0;
}

/** Rough price per person for a restaurant or bar at a Google-style price level. */
const FOOD_BY_LEVEL: Record<1 | 2 | 3 | 4, [number, number]> = {
  1: [12_00, 20_00],
  2: [25_00, 45_00],
  3: [60_00, 110_00],
  4: [120_00, 200_00],
};
/** Sights and museums with a price level: rough entry price. */
const SIGHT_BY_LEVEL: Record<1 | 2 | 3 | 4, [number, number]> = {
  1: [0, 10_00],
  2: [10_00, 25_00],
  3: [25_00, 50_00],
  4: [50_00, 90_00],
};

/** A public estimate for a suggested stop from what the place listing says. */
export function estimateFor(kind: Stop['kind'], priceLevel?: 1 | 2 | 3 | 4): CostEstimate | undefined {
  if (!priceLevel || (kind !== 'food' && kind !== 'place')) return undefined;
  const [low, high] = (kind === 'food' ? FOOD_BY_LEVEL : SIGHT_BY_LEVEL)[priceLevel];
  return { lowCents: low, highCents: high, currency: 'USD', per: 'person' };
}

/** Stops with no price: a sight with free or cheap entry, a quick bite. */
const UNPRICED: Partial<Record<Stop['kind'], [number, number]>> = {
  place: [0, 10_00],
  food: [15_00, 30_00],
  excursion: [40_00, 80_00],
};
/** Buses, metro and the odd taxi, per person per day. */
const GETTING_AROUND: [number, number] = [10_00, 20_00];
/** Prices for a whole room or car are shared by this many. */
const SHARED_BY = 2;

export type BudgetEstimate = {
  /** Per person, per day, US cents, not counting flights. */
  perDay: { lowCents: number; highCents: number };
  tier: Budget;
};

/**
 * Rough cost per person per day of a suggested plan: its stops (their own
 * estimate where they have one), the suggested stay split for two, and
 * getting around. Flights and stays already in the plan's stops are left
 * out or counted once.
 */
export function estimatePlan(days: Day[], stayNightlyCents?: number): BudgetEstimate {
  let low = 0;
  let high = 0;
  const n = Math.max(1, days.length);
  for (const s of days.flatMap((d) => d.stops)) {
    if (s.kind === 'flight' || s.homeTravel || s.anchorId) continue;
    const c = s.cost ? convertCost(s.cost, 'USD') : undefined;
    if (c) {
      const share = c.per === 'group' ? SHARED_BY : 1;
      low += c.lowCents / share;
      high += (c.highCents ?? c.lowCents) / share;
      continue;
    }
    const guess = UNPRICED[s.kind];
    if (guess) {
      low += guess[0];
      high += guess[1];
    }
  }
  const hasStay = days.some((d) => d.stops.some((s) => s.kind === 'lodging' && s.cost));
  if (!hasStay && stayNightlyCents && days.length > 1) {
    const each = ((days.length - 1) * stayNightlyCents) / SHARED_BY;
    low += each;
    high += each;
  }
  low = low / n + GETTING_AROUND[0];
  high = high / n + GETTING_AROUND[1];
  return { perDay: { lowCents: Math.round(low), highCents: Math.round(high) }, tier: tierOfDay((low + high) / 2) };
}

/** "$150–210 a day each", rounded so it doesn't look precise. */
export function perDayLabel(e: BudgetEstimate): string {
  const step = (c: number) => (c < 100_00 ? 5_00 : 10_00);
  const lo = Math.floor(e.perDay.lowCents / step(e.perDay.lowCents)) * step(e.perDay.lowCents);
  const hi = Math.ceil(e.perDay.highCents / step(e.perDay.highCents)) * step(e.perDay.highCents);
  const d = (c: number) => `$${Math.round(c / 100)}`;
  return `${hi > lo ? `${d(lo)}–${Math.round(hi / 100)}` : d(lo)} a day each`;
}

/** Share of a plan's things to do that match the traveler's interests (1 when none are picked). */
export function interestShare(days: Day[], interests: readonly Interest[]): { share: number; matched: Interest[] } {
  const doing = days.flatMap((d) => d.stops).filter((s) => s.kind === 'place' || s.kind === 'food' || s.kind === 'excursion');
  if (interests.length === 0 || doing.length === 0) return { share: interests.length ? 0 : 1, matched: [] };
  const hits = doing.filter((s) => s.tags.some((t) => interests.includes(t)));
  const matched = interests.filter((i) => doing.some((s) => s.tags.includes(i)));
  return { share: hits.length / doing.length, matched };
}

// The traveler's pick, kept on the device ---------------------------------------

export const BUDGET_KEY = 'tripfork.budget.v1';

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

export function readBudget(raw: string | null | undefined): Budget | null {
  const n = Number(raw);
  return n === 1 || n === 2 || n === 3 ? n : null;
}

export function loadBudget(): Budget {
  try {
    return readBudget(storage()?.getItem(BUDGET_KEY)) ?? DEFAULT_BUDGET;
  } catch {
    return DEFAULT_BUDGET;
  }
}

export function saveBudget(b: Budget): void {
  try {
    storage()?.setItem(BUDGET_KEY, String(b));
  } catch {
    // Unavailable: the pick still works for this visit.
  }
}

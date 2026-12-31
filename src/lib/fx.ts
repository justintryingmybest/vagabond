/**
 * Fixed, approximate exchange rates, so a trip's costs can add up to one
 * number. There's no free live source, so these are rough and labelled as
 * approximate wherever they're used. Update them now and then (last set
 * December 2026).
 */
import type { CostEstimate, Trip } from './types.ts';

/** Units of each currency for one US dollar. */
export const PER_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.87,
  GBP: 0.75,
  CHF: 0.8,
  CAD: 1.38,
  AUD: 1.52,
  MXN: 18.5,
  JPY: 150,
  THB: 33,
  RSD: 102,
};

/** Converts minor units; undefined when either currency has no rate here. */
export function convertCents(cents: number, from: string, to: string): number | undefined {
  if (from === to) return cents;
  const a = PER_USD[from];
  const b = PER_USD[to];
  if (!a || !b) return undefined;
  return Math.round((cents / a) * b);
}

export function convertCost(c: CostEstimate, to: string): CostEstimate | undefined {
  const low = convertCents(c.lowCents, c.currency, to);
  if (low === undefined) return undefined;
  const high = c.highCents === undefined ? undefined : convertCents(c.highCents, c.currency, to);
  return { ...c, lowCents: low, ...(high !== undefined ? { highCents: high } : {}), currency: to };
}

/** "$1 ≈ €0.87", for the note under a converted total. */
export function rateNote(from: string, to: string): string {
  const fmt = (cur: string, n: number) => {
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: n < 10 ? 2 : 0 }).format(n);
    } catch {
      return `${n} ${cur}`;
    }
  };
  const r = (PER_USD[to] ?? 1) / (PER_USD[from] ?? 1);
  return r >= 1 ? `${fmt(from, 1)} ≈ ${fmt(to, Math.round(r * 100) / 100)}` : `${fmt(to, 1)} ≈ ${fmt(from, Math.round((1 / r) * 100) / 100)}`;
}

const COUNTRY_CURRENCY: Record<string, string> = {
  'United States': 'USD',
  Canada: 'CAD',
  Mexico: 'MXN',
  'United Kingdom': 'GBP',
  Japan: 'JPY',
  Switzerland: 'CHF',
  Serbia: 'RSD',
  Australia: 'AUD',
  Thailand: 'THB',
  ...Object.fromEntries(
    ['Croatia', 'Germany', 'Portugal', 'Spain', 'Italy', 'France', 'Greece', 'Netherlands', 'Austria', 'Ireland', 'Belgium', 'Slovenia', 'Montenegro'].map((c) => [c, 'EUR']),
  ),
};

/** The trip's own currency: the one its stops use most, else its country's, else USD. */
export function tripCurrency(trip: Trip): string {
  const seen = new Map<string, number>();
  for (const s of trip.days.flatMap((d) => d.stops)) {
    if (s.kind === 'flight') continue; // flights are often priced from home
    const c = s.cost?.currency ?? (s.booking.priceCents ? s.booking.currency : undefined);
    if (c && /^[A-Z]{3}$/.test(c)) seen.set(c, (seen.get(c) ?? 0) + 1);
  }
  const top = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0];
  return top ?? COUNTRY_CURRENCY[trip.country] ?? 'USD';
}

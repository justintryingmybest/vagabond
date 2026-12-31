/**
 * What a trip costs: per stop, per day and for the whole trip, always per
 * person, and always clear about where a number came from:
 * - "paid": what the travelers really paid (a booked stop's price). Members
 *   see it; people outside the trip only when the author shares it
 *   (Trip.sharePaid, see publicDoc() in trip-ops.ts).
 * - "estimate": a rough cost someone typed in or a place page suggested
 *   (Stop.cost). Public, and kept when forking.
 *
 * There's no exchange-rate source, so totals in different currencies are
 * kept apart ("€420 + $80") rather than converted.
 */
import { convertCost, tripCurrency as localCurrency } from './fx.ts';
import { distanceKm } from './geo.ts';
import { minutesInNotes, sumTravelCost, tripLegs, type Leg } from './travel.ts';
import type { CostEstimate, Stop, Trip, TripAudience } from './types.ts';

export type CostSource = 'paid' | 'estimate';
/** A stop's cost for one traveler, and where the number came from. */
export type StopPrice = { cost: CostEstimate; source: CostSource };
/** Whose eyes: members see prices they paid; the public sees estimates and shared prices only. */
export type PriceView = 'member' | 'public';

export type CurrencyTotal = { currency: string; lowCents: number; highCents: number };
export type CostCategory = 'flights' | 'stays' | 'doing' | 'around';
export const categoryLabel: Record<CostCategory, string> = {
  flights: 'Flights',
  stays: 'Places to stay',
  doing: 'Food and things to do',
  around: 'Getting around',
};
export type CostTotal = {
  /**
   * Per person. Normally one entry, in the trip's currency, with other
   * currencies converted at the approximate rates in fx.ts. A currency with
   * no rate there stays as its own entry.
   */
  totals: CurrencyTotal[];
  /** The same total split by what it's for, in the trip's currency. */
  byCategory: Partial<Record<CostCategory, CurrencyTotal>>;
  /** Currencies that were converted into the trip's, for the "approximate rate" note. */
  converted: string[];
  paid: number;
  estimated: number;
  /** Stops with no cost at all, so people know the total is partial. */
  unpriced: number;
  /** Some costs were for the whole group and got split per person. */
  splitFor?: number;
  /** Includes getting between stops (estimated in travel.ts). */
  travel?: boolean;
};

/** Over this, a typed cost is treated as a mistake (about $1M in cents). */
const MAX_CENTS = 100_000_000;

/** A cost from untrusted input, or undefined. */
export function cleanCost(x: unknown): CostEstimate | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const c = x as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_CENTS;
  if (!ok(c.lowCents)) return undefined;
  if (typeof c.currency !== 'string' || !/^[A-Z]{3}$/.test(c.currency)) return undefined;
  if (c.per !== 'person' && c.per !== 'group') return undefined;
  const low = Math.round(c.lowCents);
  const out: CostEstimate = { lowCents: low, currency: c.currency, per: c.per };
  if (ok(c.highCents) && Math.round(c.highCents) > low) out.highCents = Math.round(c.highCents);
  return out;
}

/** Longest a single stop can take: three days, in minutes. */
const MAX_DURATION = 3 * 24 * 60;

/** A stop's duration from untrusted input, in whole minutes, or undefined. */
export function cleanDuration(x: unknown): number | undefined {
  if (typeof x !== 'number' || !Number.isFinite(x)) return undefined;
  const m = Math.round(x);
  return m >= 5 && m <= MAX_DURATION ? m : undefined;
}

/** "90", "90 min", "1.5 h", "1h30" or "2 hours" typed by a person, in minutes. */
export function parseDuration(text: string): number | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const hm = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\s*(?:(\d+)\s*(?:m|min|mins|minutes?)?)?$/.exec(t);
  if (hm) return cleanDuration(Number(hm[1]) * 60 + Number(hm[2] ?? 0));
  const m = /^(\d+)\s*(?:m|min|mins|minutes?)?$/.exec(t);
  return m ? cleanDuration(Number(m[1])) : undefined;
}

const AUDIENCES: TripAudience[] = ['solo', 'couples', 'friends', 'families', 'budget'];
export const audienceLabel: Record<TripAudience, string> = {
  solo: 'Solo',
  couples: 'Couples',
  friends: 'Friends',
  families: 'Families with kids',
  budget: 'Tight budget',
};
export function cleanAudience(x: unknown): TripAudience[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out = AUDIENCES.filter((a) => x.includes(a));
  return out.length ? out : undefined;
}

/**
 * People outside a trip don't see who went, and will travel in their own
 * group, so shared costs (a stay, a rental car) are split for this many.
 */
export const PUBLIC_GROUP = 2;

/** How many people a group cost is split between. */
export function travelerCount(trip: Trip, view: PriceView = 'member'): number {
  return view === 'public' ? PUBLIC_GROUP : Math.max(1, trip.members.length);
}

/** The cost for one traveler. */
export function perPerson(c: CostEstimate, people: number): CostEstimate {
  if (c.per === 'person') return c;
  const n = Math.max(1, people);
  const out: CostEstimate = { lowCents: Math.round(c.lowCents / n), currency: c.currency, per: 'person' };
  if (c.highCents !== undefined) out.highCents = Math.round(c.highCents / n);
  return out;
}

/** What each traveler who went paid for a booked stop, from its private price. */
export function paidEach(trip: Trip, s: Stop): CostEstimate | undefined {
  const b = s.booking;
  if (b.status !== 'booked' || !b.priceCents || b.priceCents <= 0) return undefined;
  const going = trip.members.filter((m) => !s.skippedBy.includes(m.userId)).length;
  return { lowCents: Math.round(b.priceCents / Math.max(1, going)), currency: b.currency ?? 'USD', per: 'person' };
}

/** A stop's cost for one traveler, or undefined when nobody knows it. */
export function stopPrice(trip: Trip, s: Stop, view: PriceView): StopPrice | undefined {
  if (view === 'member' || trip.sharePaid) {
    const paid = paidEach(trip, s);
    if (paid) return { cost: paid, source: 'paid' };
  }
  const shared = cleanCost(s.paid);
  if (shared) return { cost: perPerson(shared, 1), source: 'paid' };
  // Skipped or swapped on the trip (src/lib/outcome.ts): the estimate was for something they didn't do.
  if (s.outcome && s.outcome.status !== 'done') return undefined;
  const est = cleanCost(s.cost);
  if (est) return { cost: perPerson(est, travelerCount(trip, view)), source: 'estimate' };
  // A listed price on something not booked yet (a tour's ticket) is private like any booking, but a fine estimate for members.
  const b = s.booking;
  if (view === 'member' && b.status !== 'booked' && b.priceCents && b.priceCents > 0)
    return { cost: { lowCents: b.priceCents, currency: b.currency ?? 'USD', per: 'person' }, source: 'estimate' };
  return undefined;
}

/** Stops that count toward the cost: not the travelers' own trips from home. */
const counted = (s: Stop) => !s.homeTravel;

function sum(prices: CostEstimate[]): CurrencyTotal[] {
  const by = new Map<string, CurrencyTotal>();
  for (const c of prices) {
    const t = by.get(c.currency) ?? { currency: c.currency, lowCents: 0, highCents: 0 };
    t.lowCents += c.lowCents;
    t.highCents += c.highCents ?? c.lowCents;
    by.set(c.currency, t);
  }
  return [...by.values()].sort((a, b) => b.highCents - a.highCents);
}

export function categoryOf(s: Stop): CostCategory {
  return s.kind === 'flight' ? 'flights' : s.kind === 'lodging' ? 'stays' : s.kind === 'transit' ? 'around' : 'doing';
}

function total(trip: Trip, stops: Stop[], view: PriceView, extras: CostEstimate[]): CostTotal {
  const out: CostTotal = { totals: [], byCategory: {}, converted: [], paid: 0, estimated: 0, unpriced: 0 };
  const main = localCurrency(trip);
  const costs: { cost: CostEstimate; cat: CostCategory }[] = [];
  for (const s of stops.filter(counted)) {
    const p = stopPrice(trip, s, view);
    if (p?.source === 'estimate' && cleanCost(s.cost)?.per === 'group') out.splitFor = travelerCount(trip, view);
    if (!p) out.unpriced++;
    else {
      costs.push({ cost: p.cost, cat: categoryOf(s) });
      if (p.source === 'paid') out.paid++;
      else out.estimated++;
    }
  }
  for (const e of extras) {
    const c = cleanCost(e);
    if (c) {
      out.travel = true;
      costs.push({ cost: perPerson(c, travelerCount(trip, view)), cat: 'around' });
      if (c.per === 'group') out.splitFor = travelerCount(trip, view);
    }
  }
  // One currency where the rates allow it.
  const inMain = costs.map(({ cost, cat }) => {
    if (cost.currency === main) return { cost, cat };
    const c = convertCost(cost, main);
    if (!c) return { cost, cat };
    if (!out.converted.includes(cost.currency)) out.converted.push(cost.currency);
    return { cost: c, cat };
  });
  out.totals = sum(inMain.map((x) => x.cost));
  for (const cat of Object.keys(categoryLabel) as CostCategory[]) {
    const t = sum(inMain.filter((x) => x.cat === cat && x.cost.currency === main).map((x) => x.cost))[0];
    if (t) out.byCategory[cat] = t;
  }
  return out;
}

/**
 * One day's cost per person. `extras` are other costs of the day, such as
 * getting between stops (dayTravelCost() in travel.ts).
 */
export function dayCost(trip: Trip, dayIndex: number, view: PriceView, extras: (CostEstimate | undefined)[] = []): CostTotal {
  const day = trip.days[dayIndex];
  return total(trip, day?.stops ?? [], view, extras.filter((e): e is CostEstimate => !!e));
}

/** The whole trip's cost per person. `travel` gives each day's cost of getting around, if known. */
export function tripCost(trip: Trip, view: PriceView, travel?: (dayIndex: number) => CostEstimate | undefined): CostTotal {
  const extras = travel ? trip.days.map((_, i) => travel(i)).filter((e): e is CostEstimate => !!e) : [];
  return total(trip, trip.days.flatMap((d) => d.stops), view, extras);
}

/**
 * The legs with no cost on journeys whose stop has its own price (a ferry
 * ticket, a drive someone priced), so the same trip isn't priced twice.
 */
export function pricedLegs(trip: Trip, view: PriceView, legs: Leg[][]): Leg[][] {
  const stops = new Map(trip.days.flatMap((d) => d.stops).map((s) => [s.id, s]));
  return legs.map((day) =>
    day.map((l) => {
      const to = stops.get(l.toId);
      if (!(l.type === 'journey' && l.cost && to && stopPrice(trip, to, view))) return l;
      const { cost, ...rest } = l;
      void cost;
      return rest;
    }),
  );
}

/** Each day's cost of getting between stops, per person, for dayCost() and tripCost(). */
export function travelCosts(trip: Trip, view: PriceView, legs: Leg[][] = tripLegs(trip)): (dayIndex: number) => CostEstimate | undefined {
  const shown = pricedLegs(trip, view, legs);
  return (i) => sumTravelCost(shown[i] ?? [], travelerCount(trip, view));
}

/** Money for people, not accountants: no cents on round amounts. */
export function money(cents: number, currency: string): string {
  const whole = cents % 100 === 0 || cents >= 10_000;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format((whole ? Math.round(cents / 100) * 100 : cents) / 100);
  } catch {
    return `${(cents / 100).toFixed(whole ? 0 : 2)} ${currency}`;
  }
}

/** "€20" or "€20–30" (a range repeats the symbol only once). */
export function formatCost(c: { lowCents: number; highCents?: number; currency: string }): string {
  const low = money(c.lowCents, c.currency);
  if (c.highCents === undefined || c.highCents <= c.lowCents) return c.lowCents === 0 ? 'Free' : low;
  const high = money(c.highCents, c.currency);
  const digits = high.replace(/^[^\d]*/, '');
  return `${low}–${high.startsWith(low.replace(/[\d.,\s]+.*$/, '')) ? digits : high}`;
}

/** Estimates shouldn't look precise: round outward to a friendly step. */
function roughen(c: CurrencyTotal): CurrencyTotal {
  const unit = (n: number) => (n < 20_00 ? 1_00 : n < 100_00 ? 5_00 : n < 1000_00 ? 10_00 : 50_00);
  return {
    ...c,
    lowCents: Math.floor(c.lowCents / unit(c.lowCents)) * unit(c.lowCents),
    highCents: Math.ceil(c.highCents / unit(c.highCents)) * unit(c.highCents),
  };
}

/** "€420–600", or undefined when nothing is priced. Totals with estimates or conversions are rounded. */
export function formatTotal(t: CostTotal): string | undefined {
  if (!t.totals.length) return undefined;
  return t.totals.map((c) => formatTotalPart(t, c)).join(' + ');
}

/** One amount of a total, rounded like the total. */
export function formatTotalPart(t: CostTotal, c: CurrencyTotal): string {
  return formatCost(t.estimated || t.travel || t.converted.length ? roughen(c) : c);
}

/** Where a total's numbers came from, in plain words. */
export function sourceNote(t: CostTotal): string {
  const parts: string[] = [];
  if (t.paid && !t.estimated) parts.push('what the travelers paid');
  else if (t.paid) parts.push('partly what the travelers paid, partly estimates');
  else if (t.estimated) parts.push('estimates');
  if (t.unpriced) parts.push(`${t.unpriced} stop${t.unpriced > 1 ? 's' : ''} not priced`);
  if (t.travel) parts.push('includes getting around');
  if (t.splitFor && t.splitFor > 1) parts.push(`stays and cars split for ${t.splitFor}`);
  return parts.join(' · ');
}

// "Is this trip for me?" --------------------------------------------------

export type Pace = 'Relaxed' | 'Steady' | 'Packed';
export type TripFit = {
  pace: Pace;
  /** Things to do (sights, food, tours) on an average day. */
  stopsPerDay: number;
  /** Rough walking per day, from straight lines between nearby stops. */
  walkKmPerDay: number;
  cost: CostTotal;
  suitedFor: TripAudience[];
};

const DOING: Stop['kind'][] = ['place', 'food', 'excursion'];
/** Stops closer than this are assumed to be walked between. */
const WALKABLE_KM = 2;
/** Streets aren't straight lines. */
const DETOUR = 1.3;

/** Rough walking for one day: legs between consecutive stops that are close enough to walk. */
export function walkKm(stops: Stop[]): number {
  const on = stops.filter((s) => s.kind !== 'flight');
  let km = 0;
  for (let i = 1; i < on.length; i++) {
    const d = distanceKm(on[i - 1].location, on[i].location);
    if (d <= WALKABLE_KM) km += d * DETOUR;
  }
  return km;
}

export function tripFit(trip: Trip, view: PriceView, travel?: (dayIndex: number) => CostEstimate | undefined): TripFit {
  // Pace and walking as the trip really went: stops the travelers skipped don't count.
  const days = trip.days
    .map((d) => ({ ...d, stops: d.stops.filter((s) => s.outcome?.status !== 'skipped') }))
    .filter((d) => d.stops.some((s) => DOING.includes(s.kind)));
  const n = Math.max(1, days.length);
  const doing = days.reduce((k, d) => k + d.stops.filter((s) => DOING.includes(s.kind)).length, 0) / n;
  const walk = days.reduce((k, d) => k + walkKm(d.stops), 0) / n;
  return {
    pace: doing < 3 ? 'Relaxed' : doing <= 4.5 ? 'Steady' : 'Packed',
    stopsPerDay: Math.round(doing * 10) / 10,
    walkKmPerDay: Math.round(walk),
    cost: tripCost(trip, view, travel),
    suitedFor: cleanAudience(trip.suitedFor) ?? [],
  };
}

// Edits ----------------------------------------------------------------------

/** Set or clear (undefined) a stop's estimated cost. */
export function setStopCost(t: Trip, stopId: string, cost: CostEstimate | undefined): Trip {
  const clean = cleanCost(cost);
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        if (s.id !== stopId) return s;
        const { cost: old, ...rest } = s;
        void old;
        return clean ? { ...rest, cost: clean } : rest;
      }),
    })),
  };
}

/** Who the trip suited, as the travelers say. Empty clears it. */
export function setSuitedFor(t: Trip, list: TripAudience[]): Trip {
  const { suitedFor: old, ...rest } = t;
  void old;
  const clean = cleanAudience(list);
  return clean ? { ...rest, suitedFor: clean } : rest;
}

/** Show (or stop showing) what each traveler paid on the public page. Only the author may change it. */
export function setSharePaid(t: Trip, on: boolean, me: string): Trip {
  if (t.authorId !== me) return t;
  const { sharePaid: old, ...rest } = t;
  void old;
  return on ? { ...rest, sharePaid: true } : rest;
}

export { tripCurrency } from './fx.ts';

/** "15", "15.50" or "1,200" typed by a person, in cents; undefined if it isn't a number. */
export function parseAmount(text: string): number | undefined {
  const t = text.replace(/[,\s]/g, '').replace(/^[^\d.]+/, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const cents = Math.round(Number(t) * 100);
  return cents <= MAX_CENTS ? cents : undefined;
}

/** Set or clear (undefined) how long a stop takes. */
export function setStopDuration(t: Trip, stopId: string, minutes: number | undefined): Trip {
  const clean = cleanDuration(minutes);
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        if (s.id !== stopId) return s;
        const { durationMin: old, ...rest } = s;
        void old;
        return clean ? { ...rest, durationMin: clean } : rest;
      }),
    })),
  };
}

// What a stop takes ------------------------------------------------------------

/** A stop's own time and price, shown together on the stop. */
export type StopFacts = {
  minutes?: number;
  /** 'set' by the travelers, from their 'notes', or TripFork's 'estimate' from distance. */
  minutesFrom?: 'set' | 'notes' | 'estimate';
  price?: StopPrice;
};

/**
 * How long a stop takes and what it costs. `leg` is the way into the stop:
 * when the stop is itself the journey (a ferry, a drive to the next town),
 * its time and any cost estimate belong to the stop, not the gap before it.
 */
export function stopFacts(trip: Trip, s: Stop, view: PriceView, leg?: Leg): StopFacts {
  const out: StopFacts = {};
  const journey = leg?.type === 'journey' ? leg : undefined;
  const set = cleanDuration(s.durationMin);
  const noted = s.kind === 'transit' ? minutesInNotes(s.notes) : undefined;
  if (set) Object.assign(out, { minutes: set, minutesFrom: 'set' });
  else if (journey?.minutes) Object.assign(out, { minutes: journey.minutes, minutesFrom: journey.minutesFrom === 'traveler' ? 'notes' : 'estimate' });
  else if (noted) Object.assign(out, { minutes: noted, minutesFrom: 'notes' });
  const price = stopPrice(trip, s, view);
  if (price) out.price = price;
  else if (journey?.cost) out.price = { cost: perPerson(journey.cost, travelerCount(trip, view)), source: 'estimate' };
  return out;
}

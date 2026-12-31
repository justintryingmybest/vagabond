/**
 * Making a forked trip longer: extra days go where the trip already spends
 * its time, filled with nearby places that suit what the trip is about.
 * Every added stop is marked `suggested`, so it never looks like the original
 * traveler's pick. Where there's nothing good nearby, the day stays open
 * rather than getting filler. Pure functions: the fork screen passes in the
 * places it found.
 */
import { distanceKm } from './geo.ts';
import type { Day, Interest, LatLng, Stop, StopKind, Trip } from './types.ts';

/** The most a fork can be stretched to: two weeks, or three days past a trip that's already longer. */
export const lengthCap = (original: number) => Math.max(14, original + 3);

/** A place that could fill an extra day. Same fields as a places or tours search result. */
export type ExtendCandidate = {
  id: string;
  name: string;
  category: 'restaurant' | 'cafe' | 'market' | 'bar' | 'sight' | 'museum' | 'park' | 'tour';
  location: LatLng;
  tags: Interest[];
  rating?: number;
  bookingUrl?: string;
  provider?: string;
  priceCents?: number;
  currency?: string;
};

/** A new day to put into the copy, after `afterDayId` (a day of the original). */
export type InsertedDay = { afterDayId: string; day: Day };

export type ExtendPlan = {
  /** The original day the new days follow. */
  afterDayId: string;
  days: InsertedDay[];
  /** How many of the new days have suggestions. The rest are open. */
  filled: number;
};

const KIND: Record<ExtendCandidate['category'], StopKind> = {
  restaurant: 'food',
  cafe: 'food',
  market: 'food',
  bar: 'food',
  sight: 'place',
  museum: 'place',
  park: 'place',
  tour: 'excursion',
};

/** A suggested day: something to see or do, somewhere to eat, somewhere for the evening. */
const SLOTS: { cats: ExtendCandidate['category'][]; time: string }[] = [
  { cats: ['sight', 'museum', 'park', 'tour'], time: '10:00' },
  { cats: ['market', 'cafe', 'restaurant'], time: '13:00' },
  { cats: ['bar', 'restaurant'], time: '19:00' },
];

const isLogistics = (s: Stop) => s.kind === 'flight' || s.kind === 'transit' || s.kind === 'lodging';

/** Roughly where you are at the end of a day: its last stop that isn't a flight. */
export function dayEnd(d: Day): LatLng | undefined {
  const stops = d.stops.filter((s) => s.kind !== 'flight');
  return stops[stops.length - 1]?.location;
}

/**
 * Where extra days go: after the last day spent in the place the trip has the
 * most suggestions for (`hasPlaces`), never after the trip's last day (getting
 * home). With nowhere that has suggestions, the day before the last.
 */
export function extendAfter(t: Trip, hasPlaces: (at: LatLng) => string | undefined): { dayId: string; at?: LatLng; place?: string } | undefined {
  if (!t.days.length) return undefined;
  const middle = t.days.length > 1 ? t.days.slice(0, -1) : t.days;
  const counts = new Map<string, { n: number; last: Day; at: LatLng }>();
  for (const d of middle) {
    const at = dayEnd(d);
    const place = at && hasPlaces(at);
    if (!at || !place) continue;
    const c = counts.get(place);
    counts.set(place, { n: (c?.n ?? 0) + 1, last: d, at });
  }
  // Most days there wins; on a tie, the later place, so the extra time comes later in the trip.
  const best = [...counts.entries()].sort((a, b) => b[1].n - a[1].n || middle.indexOf(b[1].last) - middle.indexOf(a[1].last))[0];
  if (best) return { dayId: best[1].last.id, at: best[1].at, place: best[0] };
  const last = middle[middle.length - 1];
  return { dayId: last.id, at: dayEnd(last) };
}

/** Words that say what a place is, to spot one the trip already has (e.g. "Neuschwanstein"). */
const words = (s: string) =>
  new Set(
    s
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 6),
  );

/** Is this place already on the trip, by name or by being right next to a stop? */
function alreadyThere(c: ExtendCandidate, stops: Stop[]): boolean {
  const mine = words(c.name);
  // Getting-there stops ("Train Stuttgart to Munich") name cities, not places, so they don't count.
  // A tour's pin is only where it meets, so for tours only the name counts.
  return stops.some(
    (s) =>
      !isLogistics(s) &&
      ((c.category !== 'tour' && distanceKm(s.location, c.location) < 0.15) || [...words(s.title)].some((w) => mine.has(w))),
  );
}

/** What the trip is about: its stops' interests, most common first. */
function tripInterests(t: Trip): Map<Interest, number> {
  const m = new Map<Interest, number>();
  for (const d of t.days) for (const s of d.stops) for (const tag of s.tags) m.set(tag, (m.get(tag) ?? 0) + 1);
  return m;
}

/**
 * `extra` new days after `afterDayId`, each with up to three suggestions from
 * `candidates` that the trip doesn't already have, matched to the trip's
 * interests. A day with nothing to see or do is left open.
 */
export function extend(t: Trip, input: { extra: number; afterDayId: string; candidates: ExtendCandidate[]; idPrefix?: string }): ExtendPlan {
  const n = Math.max(0, Math.floor(input.extra));
  if (!n) return { afterDayId: input.afterDayId, days: [], filled: 0 };
  const all = t.days.flatMap((d) => d.stops);
  const likes = tripInterests(t);
  const score = (c: ExtendCandidate) => c.tags.reduce((s, tag) => s + Math.min(likes.get(tag) ?? 0, 3), 0) + (c.rating ?? 0);
  const pool = input.candidates.filter((c) => !alreadyThere(c, all)).sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const used = new Set<string>();
  const prefix = input.idPrefix ?? 'x';
  let filled = 0;
  const days: InsertedDay[] = [];
  for (let i = 0; i < n; i++) {
    const stops: Stop[] = [];
    let tourToday = false;
    for (const [slot, { cats, time }] of SLOTS.entries()) {
      const c = pool.find((p) => !used.has(p.id) && cats.includes(p.category) && !(tourToday && p.category === 'tour'));
      // No day built around just a meal: without something to see or do, the day stays open.
      if (!c && slot === 0) break;
      if (!c) continue;
      used.add(c.id);
      if (c.category === 'tour') tourToday = true;
      stops.push(toStop(c, `${prefix}-${i}-${slot}`, time));
    }
    if (stops.length) filled++;
    days.push({
      afterDayId: input.afterDayId,
      day: { id: `d-${prefix}-${i}`, date: '', title: stops.length ? 'Extra day · suggestions' : 'Open day', stops },
    });
  }
  return { afterDayId: input.afterDayId, days, filled };
}

function toStop(c: ExtendCandidate, id: string, time: string): Stop {
  return {
    id: `s-${id}`,
    title: c.name,
    kind: KIND[c.category],
    location: c.location,
    startTime: time,
    tags: c.tags,
    skippedBy: [],
    suggested: true,
    ...(c.id.startsWith('sample:') ? { placeId: c.id } : {}),
    booking: c.bookingUrl
      ? { status: 'to_book', url: c.bookingUrl, provider: c.provider, priceCents: c.priceCents, currency: c.currency }
      : { status: 'not_needed' },
  };
}

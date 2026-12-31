/**
 * What really happened on a trip: each stop can be marked "did it",
 * "skipped it" or "swapped it" (for something else) while traveling.
 *
 * Outcomes are shared by the trip's travelers (one per stop, like ratings)
 * and are public on a published trip, so recaps draw the real route and
 * forks copy what the travelers actually did. Anything loaded is untrusted,
 * so it always goes through cleanOutcome().
 */
import { cleanNote } from './review.ts';
import type { LatLng, OutcomeStatus, Stop, StopKind, StopOutcome, SwappedFor, Trip } from './types.ts';

export type { OutcomeStatus, StopOutcome, SwappedFor };

export const SWAP_TITLE_MAX = 80;
/** Photos a traveler can add to one stop from the Today view. */
export const STOP_PHOTOS_MAX = 6;

const STATUSES: OutcomeStatus[] = ['done', 'skipped', 'swapped'];
const KINDS: StopKind[] = ['place', 'food', 'excursion', 'flight', 'lodging', 'transit'];

function cleanLatLng(p: unknown): LatLng | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const { lat, lng } = p as { lat?: unknown; lng?: unknown };
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** A well-formed outcome, or undefined. A swap with no title becomes "done"-less: it's dropped. */
export function cleanOutcome(raw: unknown): StopOutcome | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as { status?: unknown; instead?: unknown };
  if (typeof o.status !== 'string' || !STATUSES.includes(o.status as OutcomeStatus)) return undefined;
  const status = o.status as OutcomeStatus;
  if (status !== 'swapped') return { status };
  const i = (o.instead ?? {}) as { title?: unknown; kind?: unknown; location?: unknown };
  const title = cleanNote(i.title, SWAP_TITLE_MAX);
  if (!title) return undefined;
  const instead: SwappedFor = { title };
  if (typeof i.kind === 'string' && KINDS.includes(i.kind as StopKind)) instead.kind = i.kind as StopKind;
  const loc = cleanLatLng(i.location);
  if (loc) instead.location = loc;
  return { status, instead };
}

/** Every stop's outcome cleaned, and bad ones removed. Used on what's loaded and what's published. */
export function cleanOutcomes(t: Trip): Trip {
  if (!t.days.some((d) => d.stops.some((s) => 'outcome' in s))) return t;
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((st) => {
        if (!('outcome' in st)) return st;
        const { outcome, ...s } = st;
        const clean = cleanOutcome(outcome);
        return clean ? { ...s, outcome: clean } : s;
      }),
    })),
  };
}

/** Mark a stop. Undefined clears it. A bad outcome clears it too. */
export function setOutcome(t: Trip, stopId: string, outcome: StopOutcome | undefined): Trip {
  const clean = cleanOutcome(outcome);
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((st) => {
        if (st.id !== stopId) return st;
        const { outcome: old, ...s } = st;
        void old;
        return clean ? { ...s, outcome: clean } : s;
      }),
    })),
  };
}

/** Add one of the traveler's photos (an entry from src/lib/photos.ts) to a stop, up to STOP_PHOTOS_MAX. */
export function addStopPhoto(t: Trip, stopId: string, ref: string): Trip {
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        if (s.id !== stopId) return s;
        const photos = (s.photos ?? []).filter((p) => p !== ref);
        if (photos.length >= STOP_PHOTOS_MAX) return s;
        return { ...s, photos: [...photos, ref] };
      }),
    })),
  };
}

/**
 * The stop as it really happened: a swapped stop takes the title, kind and
 * place of what the travelers did instead. Others come back unchanged.
 */
export function asItHappened(s: Stop): Stop {
  const o = s.outcome;
  if (o?.status !== 'swapped' || !o.instead) return s;
  return {
    ...s,
    title: o.instead.title,
    kind: o.instead.kind ?? s.kind,
    location: o.instead.location ?? s.location,
    placeId: undefined,
  };
}

/** Did the travelers leave this stop out? */
export const wasSkipped = (s: Stop) => s.outcome?.status === 'skipped';

/** How many stops were marked each way. */
export function outcomeCounts(t: Pick<Trip, 'days'>): { done: number; skipped: number; swapped: number; open: number } {
  const n = { done: 0, skipped: 0, swapped: 0, open: 0 };
  for (const d of t.days)
    for (const s of d.stops) {
      if (s.outcome) n[s.outcome.status]++;
      else n.open++;
    }
  return n;
}

/** True once any stop has been marked, so forks and recaps should follow the real trip. */
export const hasOutcomes = (t: Pick<Trip, 'days'>) => t.days.some((d) => d.stops.some((s) => !!s.outcome));

/**
 * The trip as it really happened, for a fork: skipped stops are left out and
 * swapped ones become what the travelers did instead. Their ratings stay
 * with the stop (they rated what they did). The planned stop's cost estimate
 * and booking link are dropped on swaps, since they were for something else.
 */
export function followReality(t: Trip): Trip {
  if (!hasOutcomes(t)) return t;
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.filter((s) => !wasSkipped(s)).map((s) => {
        if (s.outcome?.status !== 'swapped') return s;
        const real = asItHappened(s);
        const { cost, ...rest } = real;
        void cost;
        return { ...rest, booking: { status: 'not_needed' as const } };
      }),
    })),
  };
}

/** The trip as it was planned, with every mark taken off. */
export function withoutOutcomes(t: Trip): Trip {
  if (!hasOutcomes(t)) return t;
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((st) => {
        const { outcome, ...s } = st;
        void outcome;
        return s;
      }),
    })),
  };
}

/** Short label for a stop's outcome, for pills and lists. */
export function outcomeLabel(o: StopOutcome): string {
  if (o.status === 'done') return '✓ Did it';
  if (o.status === 'skipped') return 'Skipped';
  return `⇄ Swapped for ${o.instead?.title ?? 'something else'}`;
}

/** Local date on this device, YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export type TripPhase =
  | { phase: 'before'; daysToGo: number }
  | { phase: 'during'; dayIndex: number }
  | { phase: 'after'; daysSince: number };

const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T12:00:00Z`) / 86_400_000);

/** Where today falls in the trip. */
export function tripPhase(t: Pick<Trip, 'days' | 'startDate' | 'endDate'>, today: string): TripPhase {
  const i = t.days.findIndex((d) => d.date === today);
  if (i >= 0) return { phase: 'during', dayIndex: i };
  const start = t.days[0]?.date ?? t.startDate;
  const end = t.days[t.days.length - 1]?.date ?? t.endDate;
  if (dayNum(today) < dayNum(start)) return { phase: 'before', daysToGo: dayNum(start) - dayNum(today) };
  return { phase: 'after', daysSince: Math.max(0, dayNum(today) - dayNum(end)) };
}

/** The next stop to do on a day: the first one nobody has marked and `me` isn't skipping. */
export function nextStop(day: Trip['days'][number], me?: string): Stop | undefined {
  return day.stops.find((s) => !s.outcome && !(me && s.skippedBy.includes(me)));
}

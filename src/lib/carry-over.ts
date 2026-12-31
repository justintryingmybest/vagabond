/**
 * Trips a visitor makes while trying TripFork without an account. They are
 * kept on the device (browser localStorage, or Expo SQLite's localStorage on
 * iOS) and moved into the visitor's account the first time they sign in.
 *
 * Anything read back from storage is untrusted: it may be from an older
 * version of the app, or edited by hand. `readCarried()` rebuilds each trip
 * field by field from what it expects and drops anything else, and every trip
 * then goes through the same database checks as any other new trip.
 */
import { safeUrl } from './safe-url.ts';
import type {
  AnchorKind,
  Booking,
  BookingStatus,
  Day,
  EventKind,
  FlightInfo,
  Interest,
  LatLng,
  Stop,
  StopKind,
  Trip,
  TripAnchor,
  TripEvent,
} from './types.ts';

export const CARRY_KEY = 'tripfork.visitor-trips.v1';
/** More than this is not something a visitor made by hand. */
export const MAX_CARRIED = 20;
const MAX_BYTES = 1_000_000;
const MAX_DAYS = 60;
const MAX_STOPS = 60;

/** The visitor's stand-in user id in the demo (src/data/seed.ts). */
export const VISITOR_ID = 'u-me';

// Storage ----------------------------------------------------------------------

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null; // e.g. storage blocked in a private window
  }
}

/** Save the visitor's own trips (not the samples) so they survive a reload or a new tab. */
export function saveCarried(trips: Trip[]): void {
  const s = storage();
  if (!s) return;
  try {
    if (!trips.length) s.removeItem(CARRY_KEY);
    else s.setItem(CARRY_KEY, JSON.stringify({ v: 1, trips: trips.slice(0, MAX_CARRIED) }));
  } catch {
    // Full or unavailable: the trips still work for this visit.
  }
}

/** The visitor's saved trips, checked, still owned by the visitor's stand-in id. */
export function loadCarried(): Trip[] {
  const raw = storage()?.getItem(CARRY_KEY) ?? null;
  return readCarried(raw, VISITOR_ID);
}

/**
 * Take the visitor's trips out of storage to move them into `userId`'s
 * account. Removed at once, so another tab signing in at the same moment
 * finds nothing (and trip ids are kept, so a double insert fails rather than
 * making a second copy).
 */
export function takeCarried(userId: string): Trip[] {
  const s = storage();
  if (!s) return [];
  let raw: string | null = null;
  try {
    raw = s.getItem(CARRY_KEY);
    if (raw !== null) s.removeItem(CARRY_KEY);
  } catch {
    return [];
  }
  return readCarried(raw, userId);
}

/** Put trips back after a failed move, so the next sign-in tries again. */
export function returnCarried(trips: Trip[], userId: string): void {
  if (!trips.length) return;
  const back = trips.map((t) => rebind(t, userId, VISITOR_ID));
  saveCarried([...back, ...loadCarried().filter((t) => !back.some((b) => b.id === t.id))]);
}

// Checking ---------------------------------------------------------------------

/** Parse and rebuild stored trips for `me`. Never throws; bad trips are dropped. */
export function readCarried(raw: string | null, me: string): Trip[] {
  if (!raw || raw.length > MAX_BYTES) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isObj(parsed) || parsed.v !== 1 || !Array.isArray(parsed.trips)) return [];
  const out: Trip[] = [];
  const seen = new Set<string>();
  for (const t of parsed.trips.slice(0, MAX_CARRIED)) {
    const trip = cleanTrip(t, me);
    if (trip && !seen.has(trip.id)) {
      seen.add(trip.id);
      out.push(trip);
    }
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const IATA = /^[A-Z]{3}$/;
const LOCAL_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** A built-in example ('t-…') or a trip in the database (uuid). */
const FORK_SOURCE = /^(t-[a-z0-9-]{1,40}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

const INTERESTS: Interest[] = ['history', 'outdoors', 'museums', 'culinary', 'nightlife', 'art', 'shopping', 'relaxation'];
const STOP_KINDS: StopKind[] = ['place', 'food', 'excursion', 'flight', 'lodging', 'transit'];
const STATUSES: BookingStatus[] = ['not_needed', 'to_book', 'booked'];
const ANCHOR_KINDS: AnchorKind[] = ['wedding', 'celebration', 'concert', 'sports', 'conference', 'other'];
const EVENT_KINDS: EventKind[] = ['festival', 'music', 'sports', 'cultural'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Plain text, trimmed of control characters and cut to `max`. */
function text(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  return s ? s.slice(0, max) : undefined;
}
const match = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
const date = (v: unknown) => {
  const s = match(v, ISO_DATE);
  return s && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) ? s : undefined;
};

function latLng(v: unknown): LatLng | undefined {
  if (!isObj(v)) return undefined;
  const { lat, lng } = v;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** Swap the visitor's stand-in id for the account's; other people's ids don't exist in the account. */
const person = (v: unknown, me: string) => (v === VISITOR_ID || v === me ? me : undefined);

function cleanBooking(v: unknown, me: string): Booking {
  if (!isObj(v)) return { status: 'not_needed' };
  const b: Booking = { status: oneOf(v.status, STATUSES) ?? 'not_needed' };
  const owner = person(v.ownerId, me);
  if (owner) b.ownerId = owner;
  const paid = person(v.paidById, me);
  if (paid) b.paidById = paid;
  const provider = text(v.provider, 80);
  if (provider) b.provider = provider;
  const url = safeUrl(typeof v.url === 'string' ? v.url : null);
  if (url) b.url = url;
  const code = text(v.confirmationCode, 40);
  if (code) b.confirmationCode = code;
  if (typeof v.priceCents === 'number' && Number.isInteger(v.priceCents) && v.priceCents >= 0 && v.priceCents <= 100_000_000)
    b.priceCents = v.priceCents;
  const currency = match(v.currency, /^[A-Z]{3}$/);
  if (currency) b.currency = currency;
  return b;
}

function cleanFlight(v: unknown): FlightInfo | undefined {
  if (!isObj(v)) return undefined;
  const from = match(v.from, IATA);
  const to = match(v.to, IATA);
  if (!from || !to) return undefined;
  const f: FlightInfo = { from, to };
  const num = text(v.number, 12);
  if (num) f.number = num;
  const arrive = match(v.arriveTime, HHMM);
  if (arrive) f.arriveTime = arrive;
  if (v.arrivesNextDay === true) f.arrivesNextDay = true;
  return f;
}

function cleanStop(v: unknown, me: string, anchorId?: string): Stop | undefined {
  if (!isObj(v)) return undefined;
  const id = match(v.id, LOCAL_ID);
  const title = text(v.title, 120);
  const kind = oneOf(v.kind, STOP_KINDS);
  const location = latLng(v.location);
  if (!id || !title || !kind || !location) return undefined;
  const s: Stop = {
    id,
    title,
    kind,
    location,
    tags: Array.isArray(v.tags) ? [...new Set(v.tags.filter((t): t is Interest => INTERESTS.includes(t as Interest)))] : [],
    booking: cleanBooking(v.booking, me),
    skippedBy: Array.isArray(v.skippedBy) && v.skippedBy.some((u) => person(u, me)) ? [me] : [],
  };
  const start = match(v.startTime, HHMM);
  if (start) s.startTime = start;
  const notes = text(v.notes, 2000);
  if (notes) s.notes = notes;
  const placeId = match(v.placeId, LOCAL_ID);
  if (placeId) s.placeId = placeId;
  if (anchorId && v.anchorId === anchorId) s.anchorId = anchorId;
  const flight = cleanFlight(v.flight);
  if (flight) s.flight = flight;
  // Photos are not carried: a visitor's trip has none of its own.
  return s;
}

function cleanAnchor(v: unknown): TripAnchor | undefined {
  if (!isObj(v)) return undefined;
  const id = match(v.id, LOCAL_ID);
  const kind = oneOf(v.kind, ANCHOR_KINDS);
  const title = text(v.title, 120);
  const d = date(v.date);
  const location = latLng(v.location);
  if (!id || !kind || !title || !d || !location) return undefined;
  const a: TripAnchor = { id, kind, title, date: d, location, private: v.private !== false };
  const start = match(v.startTime, HHMM);
  if (start) a.startTime = start;
  const end = match(v.endTime, HHMM);
  if (end) a.endTime = end;
  const venue = text(v.venue, 120);
  if (venue) a.venue = venue;
  const area = text(v.area, 80);
  if (area) a.area = area;
  const notes = text(v.notes, 2000);
  if (notes) a.notes = notes;
  return a;
}

function cleanEvent(v: unknown): TripEvent | undefined {
  if (!isObj(v)) return undefined;
  const name = text(v.name, 80);
  const kind = oneOf(v.kind, EVENT_KINDS);
  const when = text(v.when, 80);
  return name && kind && when ? { name, kind, when } : undefined;
}

function cleanTrip(v: unknown, me: string): Trip | undefined {
  if (!isObj(v)) return undefined;
  // Only trips the visitor made have uuid ids; samples ('t-…') never move.
  const id = match(v.id, UUID);
  const title = text(v.title, 120);
  const startDate = date(v.startDate);
  const endDate = date(v.endDate);
  if (!id || !title || !startDate || !endDate || !Array.isArray(v.days) || !v.days.length) return undefined;
  const anchor = cleanAnchor(v.anchor);
  const days: Day[] = [];
  for (const d of v.days.slice(0, MAX_DAYS)) {
    if (!isObj(d)) continue;
    const dayId = match(d.id, LOCAL_ID);
    const dayDate = date(d.date);
    if (!dayId || !dayDate || !Array.isArray(d.stops)) continue;
    const stops = d.stops.slice(0, MAX_STOPS).map((s) => cleanStop(s, me, anchor?.id)).filter((s): s is Stop => !!s);
    const day: Day = { id: dayId, date: dayDate, stops };
    const dayTitle = text(d.title, 120);
    if (dayTitle) day.title = dayTitle;
    days.push(day);
  }
  if (!days.length) return undefined;
  const trip: Trip = {
    id,
    title,
    destination: text(v.destination, 120) ?? title,
    country: text(v.country, 80) ?? '',
    coverEmoji: text(v.coverEmoji, 16) ?? '🗺️',
    startDate,
    endDate,
    // A visitor's trip is always private to start with; publishing needs an account.
    visibility: 'private',
    authorId: me,
    members: [{ userId: me, role: 'owner' }],
    days,
    votes: [],
    expenses: [],
  };
  const from = match(v.forkedFromId, FORK_SOURCE);
  if (from) trip.forkedFromId = from;
  if (anchor) trip.anchor = anchor;
  const event = cleanEvent(v.event);
  if (event) trip.event = event;
  if (typeof v.editedAt === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]{5,15}Z$/.test(v.editedAt)) trip.editedAt = v.editedAt;
  return trip;
}

/** Same trip, owned by `to` instead of `from`. */
function rebind(t: Trip, from: string, to: string): Trip {
  const swap = (id?: string) => (id === from ? to : id);
  return {
    ...t,
    authorId: to,
    members: [{ userId: to, role: 'owner' }],
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => ({
        ...s,
        skippedBy: s.skippedBy.map((u) => swap(u)!),
        booking: { ...s.booking, ownerId: swap(s.booking.ownerId), paidById: swap(s.booking.paidById) },
      })),
    })),
  };
}

/**
 * Trips kept on this device for the Today view, so it works without signal.
 *
 * Only a traveler on the trip can save one, and only when they ask ("Keep on
 * this phone"). What's kept is what Today needs: the plan, booking status,
 * provider, link and confirmation code. Never prices, who paid, votes,
 * expenses or other members' ids. Copies are stored per account, removed on
 * sign-out and account deletion (clearOffline), and expire OFFLINE_KEEP_DAYS
 * after the trip ends. At most MAX_TRIPS are kept.
 *
 * Marks made with no connection wait here too (pending outcomes) and are sent
 * when the device is back online.
 *
 * Anything read back is untrusted (an older app version, or edited by hand):
 * it is rebuilt field by field, and still rendered only as text, with links
 * opened through safeUrl().
 */
import { cleanOutcome, setOutcome } from './outcome.ts';
import { cleanTripText } from './review.ts';
import type { Booking, BookingStatus, Day, LatLng, Stop, StopKind, StopOutcome, Trip } from './types.ts';

export const OFFLINE_PREFIX = 'tripfork.offline.v1.';
export const OFFLINE_KEEP_DAYS = 3;
export const MAX_TRIPS = 3;
const MAX_BYTES = 400_000;
const MAX_DAYS = 60;
const MAX_STOPS = 60;
const MAX_PENDING = 200;

type KV = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  key?(i: number): string | null;
  readonly length?: number;
};

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

/** A mark made while offline, waiting to be sent. Undefined outcome clears the mark. */
export type PendingOutcome = { tripId: string; stopId: string; outcome?: StopOutcome };

export type OfflineEntry = { savedAt: string; trip: Trip };
type Box = { v: 1; trips: OfflineEntry[]; pending: PendingOutcome[] };

/** Storage key for one account. Ids are only letters, digits and dashes. */
const keyFor = (userId: string) => `${OFFLINE_PREFIX}${userId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64)}`;

// Trimming ------------------------------------------------------------------------

/** The booking details the Today view shows: no prices, no payers. */
function offlineBooking(b: Booking): Booking {
  const out: Booking = { status: b.status };
  if (b.provider) out.provider = b.provider;
  if (b.url) out.url = b.url;
  if (b.confirmationCode) out.confirmationCode = b.confirmationCode;
  return out;
}

/** What gets written to the device: the plan and booking codes, nothing about money or other people. */
export function offlineCopy(t: Trip, me: string): Trip {
  return {
    ...t,
    members: [{ userId: me, role: t.members.find((m) => m.userId === me)?.role ?? 'viewer' }],
    votes: [],
    expenses: [],
    sharePaid: undefined,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        const { paid, ...rest } = s;
        void paid;
        return {
          ...rest,
          // Only whether *you* are skipping it.
          skippedBy: s.skippedBy.includes(me) ? [me] : [],
          booking: offlineBooking(s.booking),
        };
      }),
    })),
  };
}

// Reading back --------------------------------------------------------------------

const str = (v: unknown, max = 300): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const KINDS: StopKind[] = ['place', 'food', 'excursion', 'flight', 'lodging', 'transit'];
const STATUSES: BookingStatus[] = ['not_needed', 'to_book', 'booked'];

function latLng(v: unknown): LatLng | null {
  const p = v as { lat?: unknown; lng?: unknown } | null;
  return p && typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    ? { lat: p.lat, lng: p.lng }
    : null;
}

function readStop(v: unknown): Stop | null {
  const s = v as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return null;
  const id = str(s.id, 80);
  const title = str(s.title, 200);
  const location = latLng(s.location);
  if (!id || !title || !location || !KINDS.includes(s.kind as StopKind)) return null;
  const b = (s.booking ?? {}) as Record<string, unknown>;
  const booking: Booking = { status: STATUSES.includes(b.status as BookingStatus) ? (b.status as BookingStatus) : 'not_needed' };
  const provider = str(b.provider, 80);
  const url = str(b.url, 2000);
  const code = str(b.confirmationCode, 80);
  if (provider) booking.provider = provider;
  if (url) booking.url = url;
  if (code) booking.confirmationCode = code;
  const out: Stop = {
    id,
    title,
    kind: s.kind as StopKind,
    location,
    tags: [],
    booking,
    skippedBy: Array.isArray(s.skippedBy) ? s.skippedBy.filter((x): x is string => typeof x === 'string').slice(0, 1) : [],
  };
  const time = str(s.startTime, 5);
  if (time && /^\d{2}:\d{2}$/.test(time)) out.startTime = time;
  const notes = str(s.notes, 2000);
  if (notes) out.notes = notes;
  if (Array.isArray(s.photos)) out.photos = s.photos.filter((p): p is string => typeof p === 'string').slice(0, 12);
  if (s.homeTravel === true) out.homeTravel = true;
  if (s.anchorId && str(s.anchorId, 80)) out.anchorId = s.anchorId as string;
  const outcome = cleanOutcome(s.outcome);
  if (outcome) out.outcome = outcome;
  return out;
}

function readTrip(v: unknown): Trip | null {
  const t = v as Record<string, unknown> | null;
  if (!t || typeof t !== 'object' || !Array.isArray(t.days)) return null;
  const id = str(t.id, 80);
  const title = str(t.title, 200);
  const authorId = str(t.authorId, 80);
  if (!id || !title || !authorId || !isDate(t.startDate) || !isDate(t.endDate)) return null;
  const days: Day[] = [];
  for (const raw of t.days.slice(0, MAX_DAYS)) {
    const d = raw as Record<string, unknown> | null;
    const dayId = str(d?.id, 80);
    if (!d || !dayId || !isDate(d.date) || !Array.isArray(d.stops)) return null;
    const stops = d.stops.slice(0, MAX_STOPS).map(readStop);
    if (stops.some((s) => !s)) return null;
    const day: Day = { id: dayId, date: d.date, stops: stops as Stop[] };
    const dt = str(d.title, 120);
    if (dt) day.title = dt;
    days.push(day);
  }
  const members = Array.isArray(t.members)
    ? t.members
        .map((m) => m as { userId?: unknown; role?: unknown })
        .filter((m) => typeof m.userId === 'string' && ['owner', 'editor', 'viewer'].includes(m.role as string))
        .slice(0, 1)
        .map((m) => ({ userId: m.userId as string, role: m.role as Trip['members'][number]['role'] }))
    : [];
  return cleanTripText({
    id,
    title,
    destination: str(t.destination, 200) ?? '',
    country: str(t.country, 80) ?? '',
    coverEmoji: str(t.coverEmoji, 16) ?? '🧳',
    startDate: t.startDate,
    endDate: t.endDate,
    visibility: 'private',
    authorId,
    members,
    days,
    votes: [],
    expenses: [],
  });
}

function readBox(userId: string, today: string): Box {
  const empty: Box = { v: 1, trips: [], pending: [] };
  const s = storage();
  if (!s) return empty;
  let raw: string | null = null;
  try {
    raw = s.getItem(keyFor(userId));
  } catch {
    return empty;
  }
  if (!raw || raw.length > MAX_BYTES) return empty;
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; trips?: unknown; pending?: unknown };
    if (parsed.v !== 1) return empty;
    const trips: OfflineEntry[] = [];
    for (const e of Array.isArray(parsed.trips) ? parsed.trips.slice(0, MAX_TRIPS) : []) {
      const entry = e as { savedAt?: unknown; trip?: unknown };
      const trip = readTrip(entry?.trip);
      const savedAt = str(entry?.savedAt, 40);
      // Only trips this account is on, and not long over.
      if (!trip || !savedAt || !trip.members.some((m) => m.userId === userId)) continue;
      if (expired(trip, today)) continue;
      trips.push({ savedAt, trip });
    }
    const ids = new Set(trips.map((e) => e.trip.id));
    const pending: PendingOutcome[] = [];
    for (const p of Array.isArray(parsed.pending) ? parsed.pending.slice(0, MAX_PENDING) : []) {
      const x = p as { tripId?: unknown; stopId?: unknown; outcome?: unknown };
      const tripId = str(x?.tripId, 80);
      const stopId = str(x?.stopId, 80);
      if (!tripId || !stopId || !ids.has(tripId)) continue;
      const outcome = cleanOutcome(x.outcome);
      pending.push(outcome ? { tripId, stopId, outcome } : { tripId, stopId });
    }
    return { v: 1, trips, pending };
  } catch {
    return empty;
  }
}

const OWNER_KEY = `${OFFLINE_PREFIX}owner`;

/**
 * The account that last kept a trip on this device. Used only with no
 * connection, when the sign-in can't be refreshed and the app briefly can't
 * tell who's signed in. Cleared with everything else on sign-out.
 */
export function offlineOwner(): string | undefined {
  try {
    const v = storage()?.getItem(OWNER_KEY);
    return v && /^[a-zA-Z0-9-]{1,64}$/.test(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

function writeBox(userId: string, box: Box): boolean {
  const s = storage();
  if (!s) return false;
  try {
    if (!box.trips.length) {
      s.removeItem(keyFor(userId));
      if (s.getItem(OWNER_KEY) === userId) s.removeItem(OWNER_KEY);
    } else {
      s.setItem(keyFor(userId), JSON.stringify(box));
      s.setItem(OWNER_KEY, userId);
    }
    return true;
  } catch {
    return false; // full or blocked
  }
}

function expired(t: Pick<Trip, 'endDate' | 'days'>, today: string): boolean {
  const end = t.days[t.days.length - 1]?.date ?? t.endDate;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${end}T12:00:00Z`)) / 86_400_000);
  return days > OFFLINE_KEEP_DAYS;
}

// API -----------------------------------------------------------------------------

/** The saved copy of a trip on this device, if any. */
export function loadOffline(userId: string, tripId: string, today: string): OfflineEntry | undefined {
  return readBox(userId, today).trips.find((e) => e.trip.id === tripId);
}

/** Every trip this account keeps on the device. Also drops expired ones. */
export function listOffline(userId: string, today: string): OfflineEntry[] {
  const box = readBox(userId, today);
  writeBox(userId, box);
  return box.trips;
}

/**
 * Save or refresh a trip on this device. Returns false if it couldn't be
 * saved (storage full or blocked, or the trip is too big).
 */
export function saveOffline(userId: string, trip: Trip, today: string, now = new Date().toISOString()): boolean {
  if (!trip.members.some((m) => m.userId === userId)) return false;
  if (expired(trip, today)) return false;
  const box = readBox(userId, today);
  const entry: OfflineEntry = { savedAt: now, trip: offlineCopy(trip, userId) };
  const others = box.trips.filter((e) => e.trip.id !== trip.id);
  const next: Box = { ...box, trips: [entry, ...others].slice(0, MAX_TRIPS) };
  if (JSON.stringify(next).length > MAX_BYTES) return false;
  return writeBox(userId, next);
}

/** Remove one trip (and its unsent marks) from this device. */
export function removeOffline(userId: string, tripId: string, today: string): void {
  const box = readBox(userId, today);
  writeBox(userId, {
    ...box,
    trips: box.trips.filter((e) => e.trip.id !== tripId),
    pending: box.pending.filter((p) => p.tripId !== tripId),
  });
}

/** Marks made offline for a trip, oldest first. */
export function pendingFor(userId: string, tripId: string, today: string): PendingOutcome[] {
  return readBox(userId, today).pending.filter((p) => p.tripId === tripId);
}

/** Keep a mark made offline until it can be sent. Needs the trip saved on the device. */
export function queueOutcome(userId: string, p: PendingOutcome, today: string): boolean {
  const box = readBox(userId, today);
  if (!box.trips.some((e) => e.trip.id === p.tripId)) return false;
  // Only the latest mark per stop matters.
  const pending = [...box.pending.filter((x) => !(x.tripId === p.tripId && x.stopId === p.stopId)), p].slice(-MAX_PENDING);
  return writeBox(userId, { ...box, pending });
}

/** Forget a trip's sent marks. */
export function clearPending(userId: string, tripId: string, today: string): void {
  const box = readBox(userId, today);
  writeBox(userId, { ...box, pending: box.pending.filter((p) => p.tripId !== tripId) });
}

/** Remove one account's saved trips from this device (e.g. the visitor's, once they sign in). */
export function forgetOffline(userId: string): void {
  try {
    const s = storage();
    s?.removeItem(keyFor(userId));
    if (s?.getItem(OWNER_KEY) === userId) s.removeItem(OWNER_KEY);
  } catch {
    // nothing more to do
  }
}

/** Remove every saved trip, for every account, from this device. Run on sign-out and account deletion. */
export function clearOffline(): void {
  const s = storage();
  if (!s || typeof s.key !== 'function' || typeof s.length !== 'number') return;
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k?.startsWith(OFFLINE_PREFIX)) keys.push(k);
  }
  for (const k of keys) {
    try {
      s.removeItem(k);
    } catch {
      // nothing more to do
    }
  }
}

/** The trip with marks that haven't been sent yet shown on it. */
export function withPending(t: Trip, pending: PendingOutcome[]): Trip {
  return pending.filter((p) => p.tripId === t.id).reduce((acc, p) => setOutcome(acc, p.stopId, p.outcome), t);
}

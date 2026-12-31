/**
 * Follows and "Want to go" saves, the parts that don't need React.
 *
 * Visitors who aren't signed in can follow travelers and save trips too. Both
 * lists are kept on the device (like their own trips, src/lib/carry-over.ts)
 * and move into their account the first time they sign in. Anything read back
 * from storage is untrusted, so only well-formed ids survive, and the database
 * checks each one again (migration 0010).
 */
import { COUNTRIES } from './passport.ts';
import type { Interest, Trip } from './types.ts';

export const VISITOR_FOLLOWS_KEY = 'tripfork.visitor-follows.v1';
export const VISITOR_SAVES_KEY = 'tripfork.visitor-saves.v1';
/** More than a visitor would do by hand; the rest are dropped. */
export const MAX_VISITOR_ITEMS = 200;
export const BIO_MAX = 160;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** An account (uuid) or one of the app's built-in example travelers ('u-justin'). */
const TRAVELER_ID = /^(u-[a-z0-9-]{1,30}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
/** A trip in the database (uuid) or a built-in example ('t-croatia'). */
const TRIP_ID = /^(t-[a-z0-9-]{1,40}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
/** Usernames, as the database allows them. */
export const HANDLE = /^[a-z0-9_]{2,30}$/;

export const isTravelerId = (v: unknown): v is string => typeof v === 'string' && TRAVELER_ID.test(v);
export const isTripId = (v: unknown): v is string => typeof v === 'string' && TRIP_ID.test(v);
export const isAccountId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Parse a stored list, keeping only ids that pass `ok`, without repeats, newest first as stored. */
export function readIdList(raw: string | null, ok: (v: unknown) => v is string): string[] {
  if (!raw || raw.length > 50_000) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter(ok))].slice(0, MAX_VISITOR_ITEMS);
  } catch {
    return [];
  }
}

/** Add to the front, or take out if it's there. */
export function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, MAX_VISITOR_ITEMS);
}

// Device storage -----------------------------------------------------------------

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

export function loadList(key: string, ok: (v: unknown) => v is string): string[] {
  try {
    return readIdList(storage()?.getItem(key) ?? null, ok);
  } catch {
    return [];
  }
}

export function saveList(key: string, list: string[]): void {
  const s = storage();
  if (!s) return;
  try {
    if (!list.length) s.removeItem(key);
    else s.setItem(key, JSON.stringify(list.slice(0, MAX_VISITOR_ITEMS)));
  } catch {
    // Full or blocked: the list still works for this visit.
  }
}

/** Take a list out of storage to move it into an account. Removed at once so two tabs don't both move it. */
export function takeList(key: string, ok: (v: unknown) => v is string): string[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = s.getItem(key);
    if (raw !== null) s.removeItem(key);
    return readIdList(raw, ok);
  } catch {
    return [];
  }
}

// Profiles ----------------------------------------------------------------------

/** One line of plain text, at most BIO_MAX characters (the database cleans it the same way). */
export function cleanBio(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, BIO_MAX)
    .trim();
}

export type TravelerStats = {
  trips: number;
  countries: string[];
  days: number;
  /** What their trips are mostly about, most common first (at most 3). */
  into: Interest[];
};

/**
 * What a traveler's published trips add up to. Built only from trips they
 * chose to publish, so it says nothing their trips don't already show.
 */
export function travelerStats(trips: Trip[]): TravelerStats {
  const shared = trips.filter((t) => t.visibility === 'public' && t.publishedAt);
  const countries = [...new Set(shared.map((t) => t.country).filter((c) => c && COUNTRIES[c]))];
  const tags = new Map<Interest, number>();
  for (const t of shared)
    for (const d of t.days) for (const s of d.stops) for (const g of s.tags) tags.set(g, (tags.get(g) ?? 0) + 1);
  const into = [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
  return { trips: shared.length, countries, days: shared.reduce((n, t) => n + t.days.length, 0), into };
}

/** Published trips by the people you follow, newest first. */
export function feedFrom(trips: Trip[], following: string[], limit = 30): Trip[] {
  const set = new Set(following);
  return trips
    .filter((t) => t.visibility === 'public' && t.publishedAt && set.has(t.authorId))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .slice(0, limit);
}

export const followerLabel = (n: number) => (n === 1 ? '1 follower' : `${n.toLocaleString('en-US')} followers`);

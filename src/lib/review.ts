/**
 * Travelers' own ratings of their stops, and how forking uses them to make a
 * shorter version of a trip. Pure functions, shared by the trip, public trip
 * and fork screens.
 *
 * Review notes are public text written by users: cleanReview() keeps them
 * short and plain, and screens show them only as text.
 */
import { cleanPieceText } from './pieces.ts';
import { isPhotoRef } from './photos.ts';
import { cleanAudience, cleanCost, cleanDuration } from './prices.ts';
import type { Day, Stop, StopReview, StopVerdict, Trip, TripOrigin } from './types.ts';

/** Longest blurb on a stop or a day, in characters. */
export const REVIEW_NOTE_MAX = 280;
/** Longest blurb about a whole trip. */
export const TRIP_BLURB_MAX = 600;
/** Most photos of what was ordered on one stop. */
export const REVIEW_PHOTOS_MAX = 4;

const VERDICTS: StopVerdict[] = ['must', 'skippable'];

export const verdictLabel = (v: StopVerdict) => (v === 'must' ? 'Must do' : 'Skip if short on time');

/** Control characters and the invisible marks that can flip text direction or hide characters. */
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** A plain one-line note: no control or direction-flipping characters, single spaces, at most `max` characters. */
export function cleanNote(note: unknown, max = REVIEW_NOTE_MAX): string | undefined {
  if (typeof note !== 'string') return undefined;
  const flat = note.replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim();
  // Count by characters, not UTF-16 units, so an emoji isn't cut in half.
  const out = [...flat].slice(0, max).join('').trim();
  return out || undefined;
}

/** A review with only valid values, or undefined when nothing valid is left. Use on anything typed or loaded. */
export function cleanReview(r: unknown): StopReview | undefined {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return undefined;
  const raw = r as Record<string, unknown>;
  const out: StopReview = {};
  if (typeof raw.stars === 'number' && Number.isFinite(raw.stars)) {
    const n = Math.round(raw.stars);
    if (n >= 1 && n <= 5) out.stars = n;
  }
  if (VERDICTS.includes(raw.verdict as StopVerdict)) out.verdict = raw.verdict as StopVerdict;
  const note = cleanNote(raw.note);
  if (note) out.note = note;
  if (Array.isArray(raw.photos)) {
    const photos = [...new Set(raw.photos.filter(isPhotoRef))].slice(0, REVIEW_PHOTOS_MAX);
    if (photos.length) out.photos = photos;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Set (or clear, with undefined) one stop's review. */
export function setReview(t: Trip, stopId: string, review: StopReview | undefined): Trip {
  const clean = cleanReview(review);
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        if (s.id !== stopId) return s;
        const { review: old, ...rest } = s;
        void old;
        return clean ? { ...rest, review: clean } : rest;
      }),
    })),
  };
}

/** Set (or clear, with an empty text) a day's blurb. */
export function setDayBlurb(t: Trip, dayId: string, text: string | undefined): Trip {
  const blurb = cleanNote(text);
  return {
    ...t,
    days: t.days.map((d) => {
      if (d.id !== dayId) return d;
      const { blurb: old, ...rest } = d;
      void old;
      return blurb ? { ...rest, blurb } : rest;
    }),
  };
}

/** Set (or clear) the blurb about the whole trip. */
export function setTripBlurb(t: Trip, text: string | undefined): Trip {
  const blurb = cleanNote(text, TRIP_BLURB_MAX);
  const { blurb: old, ...rest } = t;
  void old;
  return blurb ? { ...rest, blurb } : rest;
}

export function cleanOrigin(o: unknown): TripOrigin | undefined {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return undefined;
  const raw = o as Record<string, unknown>;
  const authorName = cleanNote(raw.authorName, 60);
  if (!authorName) return undefined;
  const blurb = cleanNote(raw.blurb, TRIP_BLURB_MAX);
  return { authorName, ...(blurb ? { blurb } : {}) };
}

/**
 * Every rating and blurb on a trip passed through the cleaners, with empty
 * ones removed. Used on what's published and on what's loaded.
 */
export function cleanTripText(t: Trip): Trip {
  const out: Trip = { ...t };
  delete out.blurb;
  delete out.origin;
  const blurb = cleanNote(t.blurb, TRIP_BLURB_MAX);
  const origin = cleanOrigin(t.origin);
  if (blurb) out.blurb = blurb;
  if (origin) out.origin = origin;
  delete out.suitedFor;
  delete out.sharePaid;
  const suited = cleanAudience(t.suitedFor);
  if (suited) out.suitedFor = suited;
  if (t.sharePaid === true) out.sharePaid = true;
  out.days = t.days.map((d) => {
    const { blurb: b, originBlurb: ob, ...day } = d;
    const db = cleanNote(b);
    const dob = cleanNote(ob);
    return {
      ...day,
      ...(db ? { blurb: db } : {}),
      ...(dob ? { originBlurb: dob } : {}),
      stops: day.stops.map((st) => {
        const { review, originReview, cost: rawCost, paid: rawPaid, durationMin: rawDur, ...s } = st;
        const durationMin = cleanDuration(rawDur);
        const r = cleanReview(review);
        const or = cleanReview(originReview);
        const cost = cleanCost(rawCost);
        const paid = cleanCost(rawPaid);
        return {
          ...s,
          ...(r ? { review: r } : {}),
          ...(or ? { originReview: or } : {}),
          ...(cost ? { cost } : {}),
          ...(paid ? { paid } : {}),
          ...(durationMin ? { durationMin } : {}),
        };
      }),
    };
  });
  // Credits for pieces taken from other trips, and the note to the original traveler.
  return cleanPieceText(out);
}

/**
 * What a fork keeps of the original's ratings and blurbs, credited to its
 * traveler: theirs become the fork's "origin" text, and the fork starts with
 * none of its own. Forking a fork passes the first traveler's text along
 * where the middle one wrote none.
 */
export function carryToFork(src: Trip, copy: Trip, srcAuthorName: string): Trip {
  const srcStops = new Map(src.days.flatMap((d) => d.stops).map((s) => [s.id, s]));
  const srcDays = new Map(src.days.map((d) => [d.id, d]));
  const own = !!(src.blurb || src.days.some((d) => d.blurb || d.stops.some((s) => s.review)));
  const name = own ? srcAuthorName : (src.origin?.authorName ?? srcAuthorName);
  const tripBlurb = own ? src.blurb : src.origin?.blurb;
  const out: Trip = { ...copy };
  delete out.blurb;
  delete out.origin;
  const anything = own || !!src.origin;
  if (anything) out.origin = cleanOrigin({ authorName: name, blurb: tripBlurb });
  out.days = copy.days.map((d) => {
    const { blurb, originBlurb, ...day } = d;
    void [blurb, originBlurb];
    const from = srcDays.get(d.id);
    // A day taken whole from a third trip keeps that traveler's blurb, credited by its `from`.
    const ob = cleanNote(own && !from?.from ? from?.blurb : from?.originBlurb);
    return {
      ...day,
      ...(ob ? { originBlurb: ob } : {}),
      stops: day.stops.map((st) => {
        const { review, originReview, ...s } = st;
        void [review, originReview];
        const f = srcStops.get(st.id);
        // Likewise a stop taken from a third trip keeps that traveler's rating.
        const or = cleanReview(own && !f?.from ? f?.review : f?.originReview);
        return { ...s, ...(or ? { originReview: or } : {}) };
      }),
    };
  });
  return out;
}

/** "★★★★☆" */
export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

/** The rating that counts for a stop: the travelers' own, or on a fork, the original traveler's. */
export const takeOf = (s: Stop): StopReview | undefined => s.review ?? s.originReview;

/** Stops that are getting there or sleeping, rather than things to do. They don't count toward a day's value. */
const isLogistics = (s: Stop) => s.kind === 'flight' || s.kind === 'transit' || s.kind === 'lodging';

/** How much a stop is worth keeping: must dos far above everything, skippables at zero, unrated in the middle. */
export function stopValue(s: Stop): number {
  if (isLogistics(s)) return 0;
  const r = takeOf(s);
  if (r?.verdict === 'must') return 100;
  if (r?.verdict === 'skippable') return 0;
  if (r?.stars) return r.stars * 2;
  return 5;
}

const dayValue = (d: Day) => d.stops.reduce((n, s) => n + stopValue(s), 0);

export type CondenseInput = {
  /** How many days the shorter trip should have. */
  days: number;
  /** Days that must stay: the fixed event's day, days your own flights land on. */
  lockedDayIds?: string[];
};

export type CondensePlan = {
  /** Whole days to leave out. */
  dropDayIds: string[];
  /** "Skip if short on time" stops on the days that stay. */
  dropStopIds: string[];
  /** Must dos that are on a day that had to go. */
  missedMustDos: Stop[];
  /** Getting-there stops (ferries, drives, check-ins) on days left out, to re-plan by hand. */
  travelToCheck: Stop[];
  /** The number of days the plan really has; more than asked when locked days don't leave room. */
  days: number;
};

/**
 * A shorter version of a trip: keeps the first and last day (getting there
 * and home) and any locked days, then keeps the days whose stops are worth
 * the most, so must dos stay and skippable stops go first. On the days that
 * stay, "skip if short on time" stops are left out too.
 */
export function condense(t: Trip, input: CondenseInput): CondensePlan {
  const total = t.days.length;
  const locked = new Set(input.lockedDayIds ?? []);
  if (total > 0) locked.add(t.days[0].id);
  if (total > 1) locked.add(t.days[total - 1].id);
  const lockedCount = t.days.filter((d) => locked.has(d.id)).length;
  const target = Math.min(total, Math.max(input.days, lockedCount, 1));
  const ranked = t.days
    .map((d, i) => ({ d, i, v: dayValue(d) }))
    .filter((x) => !locked.has(x.d.id))
    // Highest value first; on a tie keep the earlier day, so the route stays in order.
    .sort((a, b) => b.v - a.v || a.i - b.i);
  const keep = new Set([...locked, ...ranked.slice(0, target - lockedCount).map((x) => x.d.id)]);
  const dropDays = t.days.filter((d) => !keep.has(d.id));
  const keptDays = t.days.filter((d) => keep.has(d.id));
  const shortened = dropDays.length > 0;
  return {
    dropDayIds: dropDays.map((d) => d.id),
    dropStopIds: shortened
      ? keptDays.flatMap((d) => d.stops.filter((s) => takeOf(s)?.verdict === 'skippable' && !s.anchorId).map((s) => s.id))
      : [],
    missedMustDos: dropDays.flatMap((d) => d.stops.filter((s) => takeOf(s)?.verdict === 'must')),
    travelToCheck: dropDays.flatMap((d) => d.stops.filter((s) => s.kind === 'transit' || s.kind === 'lodging')),
    days: keptDays.length,
  };
}

/** How many of a trip's stops the travelers rated, and how many are must dos. */
export function reviewCounts(t: Trip) {
  const stops = t.days.flatMap((d) => d.stops);
  return {
    rated: stops.filter((s) => takeOf(s)).length,
    must: stops.filter((s) => takeOf(s)?.verdict === 'must').length,
    skippable: stops.filter((s) => takeOf(s)?.verdict === 'skippable').length,
  };
}

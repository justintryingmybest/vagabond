/**
 * Forking a piece of a trip, mixing trips, and the fork tree.
 *
 * - Take one stop, or one or more days, from someone's published trip into a
 *   trip of your own (takeInto) or into a new trip (pieceForkOptions, which
 *   feeds forkTrip so it counts as a fork and keeps the credit).
 * - Pieces keep their traveler's credit (Stop.from, Day.from, Trip.mixedFrom)
 *   and their rating, shown as theirs. Photos, bookings and what they paid
 *   stay with the original, as when forking a whole trip.
 * - forkTree() lists the published trips that forked a trip or took pieces of
 *   it, and what each changed. Only published trips are ever in it; the
 *   private copies are a number, never names.
 *
 * Pure functions, shared by the stores and the screens.
 */
import { addDays } from './dates.ts';
import { asItHappened } from './outcome.ts';
import { cleanNote, cleanReview } from './review.ts';
import type { ForkOptions } from './trip-ops.ts';
import type { Day, PieceCredit, Stop, Trip } from './types.ts';

/** Longest note to the original traveler, in characters. */
export const FORK_NOTE_MAX = 280;
/** Most other trips one trip lists as mixed in. */
export const MIXED_FROM_MAX = 12;

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A credit with only valid values, or undefined. `key` is the extra id a stop or day credit carries. */
export function cleanCredit<K extends 'stopId' | 'dayId'>(c: unknown, key?: K): (PieceCredit & Partial<Record<K, string>>) | undefined {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return undefined;
  const raw = c as Record<string, unknown>;
  const tripId = typeof raw.tripId === 'string' && ID.test(raw.tripId) ? raw.tripId : undefined;
  const title = cleanNote(raw.title, 80);
  const authorName = cleanNote(raw.authorName, 60);
  if (!tripId || !title || !authorName) return undefined;
  const out = { tripId, title, authorName } as PieceCredit & Partial<Record<K, string>>;
  if (key) {
    const v = raw[key];
    if (typeof v !== 'string' || !ID.test(v)) return undefined;
    (out as Record<string, string>)[key] = v;
  }
  return out;
}

/** The fork note and credits on a trip passed through the cleaners, with bad ones removed. Part of cleanTripText(). */
export function cleanPieceText(t: Trip): Trip {
  const out: Trip = { ...t };
  delete out.forkNote;
  delete out.mixedFrom;
  const note = cleanNote(t.forkNote, FORK_NOTE_MAX);
  if (note) out.forkNote = note;
  if (Array.isArray(t.mixedFrom)) {
    const seen = new Set<string>();
    const list = t.mixedFrom
      .map((c) => cleanCredit(c))
      .filter((c): c is PieceCredit => !!c && !seen.has(c.tripId) && !!seen.add(c.tripId))
      .slice(0, MIXED_FROM_MAX);
    if (list.length) out.mixedFrom = list;
  }
  out.days = t.days.map((d) => {
    const { from: df, ...day } = d;
    const dc = cleanCredit(df, 'dayId');
    return {
      ...day,
      ...(dc ? { from: dc as Day['from'] } : {}),
      stops: day.stops.map((st) => {
        const { from: sf, ...s } = st;
        const sc = cleanCredit(sf, 'stopId');
        return { ...s, ...(sc ? { from: sc as Stop['from'] } : {}) };
      }),
    };
  });
  return out;
}

/** Set (or clear, with empty text) the note to the original traveler. */
export function setForkNote(t: Trip, text: string | undefined): Trip {
  const note = cleanNote(text, FORK_NOTE_MAX);
  const { forkNote: old, ...rest } = t;
  void old;
  return note ? { ...rest, forkNote: note } : rest;
}

/** Stops that can't be taken on their own: getting to the traveler's home, and their fixed event. */
/** Stops someone can take: not getting home, not the fixed event, and not one the travelers skipped. */
export const canTakeStop = (s: Stop) => !s.homeTravel && !s.anchorId && s.outcome?.status !== 'skipped';

const credit = (src: Trip, authorName: string): PieceCredit => ({
  tripId: src.id,
  title: src.title,
  authorName: authorName.trim() || 'the original traveler',
});

/**
 * A stop from someone's trip, ready to go in yours: their rating becomes
 * originReview, credited by `from`; photos, bookings, what they paid and who
 * skipped it stay behind. A stop they took from a third trip keeps that
 * first credit.
 */
export function pieceStop(src: Trip, planned: Stop, authorName: string, id: string): Stop {
  // A stop they swapped comes over as what they really did, without the planned stop's price or booking.
  const swapped = planned.outcome?.status === 'swapped';
  const s: Stop = swapped ? { ...asItHappened(planned), cost: undefined, paid: undefined, booking: { status: 'not_needed' } } : planned;
  const { photos, paid, review, originReview, anchorId, homeTravel, suggested, from, outcome, cost: rawCost, ...rest } = s;
  void [photos, anchorId, homeTravel, suggested, outcome, rawCost];
  const cost = s.cost ?? paid;
  // Their own rating when they wrote one; otherwise the one they carried from the stop's first traveler.
  const take = cleanReview(from || !review ? (originReview ?? review) : review);
  return {
    ...structuredClone(rest),
    id,
    ...(cost ? { cost: structuredClone(cost) } : {}),
    ...(take ? { originReview: take } : {}),
    skippedBy: [],
    booking: {
      status: s.booking.status === 'not_needed' ? 'not_needed' : 'to_book',
      ...(s.booking.url ? { url: s.booking.url } : {}),
      ...(s.booking.provider ? { provider: s.booking.provider } : {}),
    },
    from: from ?? { ...credit(src, authorName), stopId: s.id },
  };
}

/** A whole day from someone's trip, on `date`, with its stops taken as pieces and its blurb kept as theirs. */
export function pieceDay(src: Trip, d: Day, authorName: string, id: string, date: string): Day {
  const ob = cleanNote(d.blurb ?? d.originBlurb);
  return {
    id,
    date,
    ...(d.title ? { title: d.title } : {}),
    ...(ob ? { originBlurb: ob } : {}),
    stops: d.stops.filter(canTakeStop).map((s, n) => pieceStop(src, s, authorName, `${id}-s${n}`)),
    from: d.from ?? { ...credit(src, authorName), dayId: d.id },
  };
}

/** What to take: one stop, or whole days (in the source trip's order). */
export type PiecePick = { stopId: string } | { dayIds: string[] };

/** Where it goes in your trip: onto one day, or (days only) as new days after your last one. */
export type PieceTarget = { dayId: string } | { atEnd: true };

/** Put a stop on a day by its start time, or at the end when it has none. */
function placeByTime(stops: Stop[], s: Stop): Stop[] {
  const at = s.startTime ? stops.findIndex((x) => !!x.startTime && x.startTime > s.startTime!) : -1;
  return at < 0 ? [...stops, s] : [...stops.slice(0, at), s, ...stops.slice(at)];
}

/**
 * Your trip with the picked pieces of `src` added, credited to its traveler.
 * `idBase` makes the new stop and day ids, so the same edit can be applied
 * again to a fresher copy of your trip and give the same result.
 */
export function takeInto(dest: Trip, src: Trip, authorName: string, pick: PiecePick, target: PieceTarget, idBase: string): Trip {
  if (dest.id === src.id) return dest;
  let out: Trip = dest;
  if ('stopId' in pick) {
    const s = src.days.flatMap((d) => d.stops).find((x) => x.id === pick.stopId);
    const dayId = 'dayId' in target ? target.dayId : dest.days[dest.days.length - 1]?.id;
    if (!s || !canTakeStop(s) || !dest.days.some((d) => d.id === dayId)) return dest;
    const stop = pieceStop(src, s, authorName, `${idBase}-s0`);
    out = { ...dest, days: dest.days.map((d) => (d.id === dayId ? { ...d, stops: placeByTime(d.stops, stop) } : d)) };
  } else {
    const days = src.days.filter((d) => pick.dayIds.includes(d.id));
    if (!days.length) return dest;
    if ('dayId' in target) {
      if (!dest.days.some((d) => d.id === target.dayId)) return dest;
      // Merged onto one of your days: their stops go in by time, credited one by one.
      let n = 0;
      const stops = days.flatMap((d) => d.stops.filter(canTakeStop)).map((s) => pieceStop(src, s, authorName, `${idBase}-s${n++}`));
      out = {
        ...dest,
        days: dest.days.map((d) => (d.id === target.dayId ? { ...d, stops: stops.reduce(placeByTime, d.stops) } : d)),
      };
    } else {
      const last = dest.days.length ? dest.endDate : dest.startDate;
      const first = dest.days.length ? 1 : 0;
      const added = days.map((d, i) => pieceDay(src, d, authorName, `${idBase}-d${i}`, addDays(last, first + i)));
      out = {
        ...dest,
        days: [...dest.days, ...added],
        endDate: added[added.length - 1].date,
      };
    }
  }
  return withMixCredit(out, src, authorName);
}

/** List `src` among the trips this one mixed in, unless it's the trip it was forked from. */
export function withMixCredit(t: Trip, src: Trip, authorName: string): Trip {
  if (src.id === t.id || src.id === t.forkedFromId) return t;
  const list = (t.mixedFrom ?? []).filter((c) => c.tripId !== src.id);
  return { ...t, mixedFrom: [...list, credit(src, authorName)].slice(-MIXED_FROM_MAX) };
}

/**
 * forkTrip choices that make a new trip of only the picked pieces, so it
 * counts as a fork of `src` and keeps its credit.
 */
export function pieceForkOptions(src: Trip, pick: PiecePick): Pick<ForkOptions, 'dropDayIds' | 'dropStopIds' | 'dropAnchor'> {
  if ('stopId' in pick) {
    const day = src.days.find((d) => d.stops.some((s) => s.id === pick.stopId));
    if (!day) return {};
    return {
      dropDayIds: src.days.filter((d) => d !== day).map((d) => d.id),
      dropStopIds: day.stops.filter((s) => s.id !== pick.stopId).map((s) => s.id),
      dropAnchor: true,
    };
  }
  const keep = new Set(pick.dayIds);
  const keepsEvent = !!src.anchor && src.days.some((d) => keep.has(d.id) && d.date === src.anchor!.date);
  return {
    dropDayIds: src.days.filter((d) => !keep.has(d.id)).map((d) => d.id),
    ...(keepsEvent ? {} : { dropAnchor: true }),
  };
}

/** A name for a trip made of pieces: "Belém in Lisbon", "2 days in Lisbon", or the stop's own name. Credit shows separately. */
export function pieceTitle(src: Trip, pick: PiecePick): string {
  const place = src.destination.split(',')[0].trim() || src.title;
  if ('stopId' in pick) {
    const s = src.days.flatMap((d) => d.stops).find((x) => x.id === pick.stopId);
    return s?.title ?? src.title;
  }
  const days = src.days.filter((d) => pick.dayIds.includes(d.id));
  if (days.length === 1 && days[0].title) return `${days[0].title} in ${place}`;
  return `${days.length} day${days.length === 1 ? '' : 's'} in ${place}`;
}

// Fork tree -------------------------------------------------------------------

export const isPublished = (t: Trip) => t.visibility === 'public' && !!t.publishedAt;

export type TreeNode = {
  trip: Trip;
  /** A fork of its parent, or a trip that took pieces of it. */
  via: 'fork' | 'pieces';
  /** What changed, in short phrases. */
  changes: string[];
  /** Their note to the parent's traveler (forks only). */
  note?: string;
  children: TreeNode[];
};

const isLogistics = (s: Stop) => s.kind === 'flight' || s.kind === 'transit' || s.kind === 'lodging';

/** "A", "A and B", "A, B and 3 more". */
export function listOf(names: string[], max = 2): string {
  if (names.length <= max) return names.length === 2 ? `${names[0]} and ${names[1]}` : names.join(', ');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}

const tookPieceOf = (t: Trip, parentId: string) =>
  t.days.some((d) => d.from?.tripId === parentId || d.stops.some((s) => s.from?.tripId === parentId)) ||
  !!t.mixedFrom?.some((c) => c.tripId === parentId);

/** What a published fork (or trip with pieces) changed from its parent, in short phrases. */
export function forkChanges(parent: Trip, child: Trip, via: TreeNode['via']): string[] {
  const out: string[] = [];
  if (via === 'pieces') {
    const days = child.days.filter((d) => d.from?.tripId === parent.id);
    const dayIds = new Set(days.map((d) => d.id));
    const stops = child.days
      .filter((d) => !dayIds.has(d.id))
      .flatMap((d) => d.stops)
      .filter((s) => s.from?.tripId === parent.id);
    if (days.length) {
      out.push(
        `Took ${listOf(days.map((d) => {
          const i = parent.days.findIndex((p) => p.id === d.from!.dayId);
          return `${i >= 0 ? `Day ${i + 1}` : 'a day'}${d.title ? ` (${d.title})` : ''}`;
        }))}`,
      );
    }
    if (stops.length) out.push(`Took ${listOf(stops.map((s) => s.title))}`);
    if (!out.length) out.push('Took a piece of this trip');
    return out;
  }
  if (child.days.length !== parent.days.length) {
    out.push(`Made it ${child.days.length} day${child.days.length === 1 ? '' : 's'} instead of ${parent.days.length}`);
  }
  const parentIds = new Set(parent.days.flatMap((d) => d.stops.map((s) => s.id)));
  const childIds = new Set(child.days.flatMap((d) => d.stops.map((s) => s.id)));
  // Stops the parent's travelers skipped on the trip were never in the fork, so they weren't the forker's change.
  const dropped = parent.days
    .flatMap((d) => d.stops)
    .filter((s) => !isLogistics(s) && !s.anchorId && !childIds.has(s.id) && s.outcome?.status !== 'skipped');
  // When whole days went, say so through the length; name the stops left out of days that stayed.
  const keptDays = new Set(child.days.map((d) => d.id));
  const droppedOnKept = dropped.filter((s) => keptDays.has(parent.days.find((d) => d.stops.includes(s))!.id));
  if (droppedOnKept.length) out.push(`Left out ${listOf(droppedOnKept.map((s) => s.title))}`);
  // Getting home and the fixed event are personal, so they're never named here.
  const added = child.days.flatMap((d) => d.stops).filter((s) => !parentIds.has(s.id) && !s.homeTravel && !s.anchorId);
  const ownFlights = added.filter((s) => s.kind === 'flight');
  const suggested = added.filter((s) => s.suggested);
  const fromElsewhere = added.filter((s) => s.from && s.from.tripId !== parent.id);
  const picked = added.filter((s) => s.kind !== 'flight' && !s.suggested && !(s.from && s.from.tripId !== parent.id));
  if (picked.length) out.push(`Added ${listOf(picked.map((s) => s.title))}`);
  if (ownFlights.length) out.push('Used their own flights');
  if (suggested.length) out.push(`Added ${suggested.length} TripFork suggestion${suggested.length === 1 ? '' : 's'}`);
  const mixed = (child.mixedFrom ?? []).filter((c) => c.tripId !== parent.id);
  if (mixed.length) {
    out.push(`Mixed in ${listOf(mixed.map((c) => `${c.authorName}’s “${c.title}”`), 1)}`);
  } else if (fromElsewhere.length) {
    out.push(`Mixed in ${listOf(fromElsewhere.map((s) => s.title))} from other trips`);
  }
  if (!out.length) out.push('Kept the plan, on their own dates');
  return out;
}

/**
 * The published trips that forked `root` or took pieces of it, and theirs in
 * turn, newest first. At most `depth` levels and `limit` trips, so a popular
 * trip's tree stays readable. Unpublished trips never appear.
 */
export function forkTree(root: Trip, all: Trip[], { depth = 3, limit = 40 } = {}): TreeNode[] {
  const pub = all.filter(isPublished);
  const seen = new Set([root.id]);
  let count = 0;
  const grow = (parent: Trip, level: number): TreeNode[] => {
    if (level > depth) return [];
    const kids: { trip: Trip; via: TreeNode['via'] }[] = [];
    for (const t of pub) {
      if (seen.has(t.id)) continue;
      if (t.forkedFromId === parent.id) kids.push({ trip: t, via: 'fork' });
      else if (tookPieceOf(t, parent.id)) kids.push({ trip: t, via: 'pieces' });
    }
    kids.sort((a, b) => (b.trip.publishedAt ?? '').localeCompare(a.trip.publishedAt ?? ''));
    const out: TreeNode[] = [];
    for (const k of kids) {
      if (count >= limit) break;
      seen.add(k.trip.id);
      count++;
      const note = k.via === 'fork' ? cleanNote(k.trip.forkNote, FORK_NOTE_MAX) : undefined;
      out.push({ trip: k.trip, via: k.via, changes: forkChanges(parent, k.trip, k.via), ...(note ? { note } : {}), children: [] });
    }
    for (const n of out) n.children = grow(n.trip, level + 1);
    return out;
  };
  return grow(root, 1);
}

/** How many forks of a trip are kept private: its fork count less the published forks shown. Never below zero. */
export const privateCopies = (forkCount: number, tree: TreeNode[]) =>
  Math.max(0, forkCount - tree.filter((n) => n.via === 'fork').length);

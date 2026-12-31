/**
 * Pure trip edits shared by the demo store and the cloud store. Each returns a
 * new Trip, so the cloud store can re-apply an edit to a fresher copy of the
 * trip when a friend saved first.
 */
import { anchorLabel, isLockedDay } from './anchor.ts';
import { addDays } from './dates.ts';
import { cleanOutcomes, followReality } from './outcome.ts';
import { paidEach } from './prices.ts';
import { carryToFork, cleanTripText } from './review.ts';
import type { InsertedDay } from './extend.ts';
import type { Booking, Day, LatLng, Stop, Trip, TripAnchor } from './types.ts';

type StopT = Trip['days'][number]['stops'][number];

export function editStop(t: Trip, stopId: string, fn: (s: StopT) => StopT): Trip {
  return {
    ...t,
    days: t.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.id === stopId ? fn(s) : s)) })),
  };
}

export const toggleSkip = (t: Trip, stopId: string, me: string): Trip =>
  editStop(t, stopId, (s) => ({
    ...s,
    skippedBy: s.skippedBy.includes(me) ? s.skippedBy.filter((id) => id !== me) : [...s.skippedBy, me],
  }));

export const updateBooking = (t: Trip, stopId: string, patch: Partial<Booking>): Trip =>
  editStop(t, stopId, (s) => ({ ...s, booking: { ...s.booking, ...patch } }));

export const castVote = (t: Trip, voteId: string, optionId: string, me: string): Trip => ({
  ...t,
  votes: t.votes.map((v) =>
    v.id !== voteId
      ? v
      : {
          ...v,
          options: v.options.map((o) => ({
            ...o,
            voterIds:
              o.id === optionId
                ? [...o.voterIds.filter((id) => id !== me), me]
                : o.voterIds.filter((id) => id !== me),
          })),
        },
  ),
});

/** Append a stop to one day. Does nothing if the day isn't on the trip. */
export function addStop(t: Trip, dayId: string, stop: StopT): Trip {
  if (!t.days.some((d) => d.id === dayId)) return t;
  return { ...t, days: t.days.map((d) => (d.id === dayId ? { ...d, stops: [...d.stops, stop] } : d)) };
}

/** Swap two days' plans. Days holding the trip's fixed event are locked, so those swaps do nothing. */
export function swapDays(t: Trip, dayA: string, dayB: string): Trip {
  const a = t.days.find((d) => d.id === dayA);
  const b = t.days.find((d) => d.id === dayB);
  if (!a || !b || isLockedDay(a) || isLockedDay(b)) return t;
  return {
    ...t,
    days: t.days.map((d) =>
      d.id === dayA
        ? { ...d, title: b.title, stops: b.stops }
        : d.id === dayB
          ? { ...d, title: a.title, stops: a.stops }
          : d,
    ),
  };
}

/** Choices made on the "Make it yours" screen when forking. */
export type ForkOptions = {
  title?: string;
  /** New first day; every day moves by the same amount. */
  startDate?: string;
  /** Stops to leave out of the copy. */
  dropStopIds?: string[];
  /** Whole days to leave out. Later days move up, so the trip gets shorter. */
  dropDayIds?: string[];
  /**
   * The forker's own date for the trip's fixed event (their wedding day).
   * The whole trip moves so the event lands on it; wins over startDate.
   */
  anchorDate?: string;
  /** The forker's own name for the event, e.g. "Sam and Alex's wedding". */
  anchorTitle?: string;
  /** Plan without the fixed event: its stops are left out and nothing is locked. Leaving out the event's day does the same. */
  dropAnchor?: boolean;
  /**
   * Stops to add to the copy, such as the traveler's own flights. A stop that
   * `replaces` others takes the place of the first one; otherwise it goes in
   * by start time. If its day was left out, it moves to the next kept day.
   */
  addStops?: AddedStop[];
  /** The original traveler's name, to credit their ratings and blurbs on the copy. */
  authorName?: string;
  /** New days to add (a longer trip), each after a day of the original. See src/lib/extend.ts. */
  insertDays?: InsertedDay[];
  /**
   * Copy the original plan as it was written. By default a fork follows what
   * the travelers really did: stops they skipped are left out and swapped
   * stops become what they did instead (src/lib/outcome.ts).
   */
  asPlanned?: boolean;
};

export type AddedStop = { dayId: string; stop: StopT; replaces?: string[] };

/** A private copy of a trip for `me`. Keeps the plan, not the group's personal state. */
export function forkTrip(planned: Trip, id: string, me: string, opts: ForkOptions = {}): Trip {
  const src = opts.asPlanned ? planned : followReality(planned);
  // Leaving out the event's own day means planning without the event.
  const eventDayDropped = !!src.anchor && src.days.some((d) => d.date === src.anchor!.date && opts.dropDayIds?.includes(d.id));
  const dropAnchor = opts.dropAnchor || eventDayDropped;
  const anchor = dropAnchor ? undefined : src.anchor;
  let shift = opts.startDate ? daysBetween(src.startDate, opts.startDate) : 0;
  if (anchor && opts.anchorDate) shift = daysBetween(anchor.date, opts.anchorDate);
  const added = opts.addStops ?? [];
  const drop = new Set([...(opts.dropStopIds ?? []), ...added.flatMap((a) => a.replaces ?? [])]);
  // Getting to and from the author's home is theirs, not the copy's.
  for (const d of src.days) for (const s of d.stops) if (s.homeTravel) drop.add(s.id);
  if (src.anchor && dropAnchor) {
    for (const d of src.days) for (const s of d.stops) if (s.anchorId === src.anchor.id) drop.add(s.id);
  }
  const copy: Trip = {
    ...structuredClone(src),
    id,
    title: opts.title?.trim() || `${src.title} (my version)`,
    startDate: addDays(src.startDate, shift),
    endDate: addDays(src.endDate, shift),
    visibility: 'private',
    publishedAt: undefined,
    slug: undefined,
    forkedFromId: src.id,
    // The recap's photo picks are the author's own; a fork makes its own recap.
    recap: undefined,
    // Who it suited and whether to show prices are the author's calls about their own trip.
    suitedFor: undefined,
    sharePaid: undefined,
    // Their note to the trip they forked is theirs to send, not the copy's.
    forkNote: undefined,
    // The group's planning state belongs to their trip.
    lockedAt: undefined,
    roughMonth: undefined,
    authorId: me,
    members: [{ userId: me, role: 'owner' }],
    votes: [],
    expenses: [],
  };
  const dropDays = new Set(opts.dropDayIds ?? []);
  const kept = copy.days.filter((d) => !dropDays.has(d.id));
  const base = kept.length ? kept : copy.days;
  // Added days go after their day of the original, or after the nearest earlier day that's kept.
  const inserts = opts.insertDays ?? [];
  const srcOrder = src.days.map((d) => d.id);
  const hostOf = (id: string) => {
    for (let i = srcOrder.indexOf(id); i >= 0; i--) if (base.some((d) => d.id === srcOrder[i])) return srcOrder[i];
    return base[0]?.id;
  };
  const days: Day[] = [];
  for (const d of base) {
    days.push(d);
    for (const x of inserts) if (hostOf(x.afterDayId) === d.id) days.push(structuredClone(x.day));
  }
  // With days left out or added, they all run on from the start date so the trip gets shorter or longer.
  const compact = days.length !== copy.days.length || inserts.length > 0;
  if (compact && anchor) {
    // Keep the event on its date: the trip starts as many days before it as are kept before it.
    const at = days.findIndex((d) => d.date === anchor.date);
    if (at >= 0) copy.startDate = addDays(anchor.date, shift - at);
  }
  if (compact) copy.endDate = addDays(copy.startDate, days.length - 1);
  if (anchor) {
    copy.anchor = {
      ...structuredClone(anchor),
      date: addDays(anchor.date, shift),
      ...(opts.anchorTitle?.trim() ? { title: opts.anchorTitle.trim() } : {}),
    };
    // A guest list belongs to the original event, not the copy.
    delete copy.anchor.sharedEventId;
  } else {
    delete copy.anchor;
  }
  copy.days = days.map((d, i) => ({
    ...d,
    date: compact ? addDays(copy.startDate, i) : addDays(d.date, shift),
    // Photos are the author's memories, so they stay with the original.
    stops: d.stops.filter((s) => !drop.has(s.id)).map(({ photos, paid, outcome, ...s }) => {
      // What happened on their trip is theirs; the copy starts unmarked.
      void [photos, outcome];
      // What the original travelers paid becomes the copy's estimate.
      const cost = s.cost ?? paid;
      return {
        ...s,
        ...(cost ? { cost } : {}),
        ...(anchor && s.anchorId === anchor.id && opts.anchorTitle?.trim() && d.date === anchor.date
          ? { title: opts.anchorTitle.trim() }
          : {}),
        skippedBy: [],
        booking: {
          status: s.booking.status === 'not_needed' ? 'not_needed' : 'to_book',
          url: s.booking.url,
          provider: s.booking.provider,
        },
      };
    }),
  }));
  for (const a of added) placeStop(copy, src, a, drop);
  // Ratings and blurbs stay the original traveler's, shown on the copy with their name.
  return carryToFork(src, copy, opts.authorName?.trim() || 'the original traveler');
}

/** Put an added stop on its day (or the next kept one) in a sensible spot. */
function placeStop(copy: Trip, src: Trip, a: AddedStop, drop: Set<string>) {
  if (!copy.days.length) return;
  const srcIndex = src.days.findIndex((d) => d.id === a.dayId);
  const day =
    copy.days.find((d) => d.id === a.dayId) ??
    copy.days.find((d) => src.days.findIndex((s) => s.id === d.id) > srcIndex) ??
    copy.days[copy.days.length - 1];
  const stops = day.stops;
  let at = -1;
  const original = src.days.find((d) => d.id === day.id)?.stops ?? [];
  const firstReplaced = day.id === a.dayId ? original.findIndex((s) => a.replaces?.includes(s.id)) : -1;
  if (firstReplaced >= 0) {
    // Count the kept stops that came before the replaced one.
    at = original.slice(0, firstReplaced).filter((s) => !drop.has(s.id)).length;
  } else if (a.stop.startTime) {
    at = stops.findIndex((s) => !!s.startTime && s.startTime > a.stop.startTime!);
  } else if (day === copy.days[0]) {
    at = 0;
  }
  if (at < 0 || at > stops.length) at = stops.length;
  day.stops = [...stops.slice(0, at), { ...a.stop }, ...stops.slice(at)];
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Link name for a published trip: words from the title plus a short piece of the id, e.g. "lisbon-long-weekend-3f9a". */
export function makeSlug(title: string, id: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  const tail = id.replace(/[^a-z0-9]/gi, '').slice(0, 4).toLowerCase();
  return words ? `${words}-${tail}` : tail;
}

/** Random v4 UUID, so new trips have their database id before they're saved. */
export function uuid(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Fields stored as table columns rather than inside the trip documents. */
export type TripColumns = Pick<Trip, 'id' | 'authorId' | 'visibility' | 'publishedAt' | 'slug' | 'forkedFromId' | 'members' | 'editedAt'>;
export type TripDoc = Omit<Trip, keyof TripColumns>;

/** The exact details of a private fixed event's stop, kept for members. */
type AnchorStopDetail = { title: string; notes?: string; location: LatLng };

/** What only members of a trip can read (the `trip_private` table). */
export type PrivateDoc = {
  votes: Trip['votes'];
  expenses: Trip['expenses'];
  stops: Record<string, { skippedBy: string[]; booking: Booking; anchor?: AnchorStopDetail }>;
  /** The whole fixed event, when it's private. */
  anchor?: TripAnchor;
  /** Flights to and from home, with where they sit, since the public plan leaves them out. */
  homeStops?: { dayId: string; at: number; stop: Stop }[];
  /** When the organizer locked the plan. */
  lockedAt?: string;
};

/** Is the trip's fixed event hidden from people outside the trip? Private unless the author says otherwise. */
export const anchorIsPrivate = (a: TripAnchor) => a.private !== false;

/** About 10 km: enough to show the region on a map, not the venue. */
const rough = (p: LatLng): LatLng => ({ lat: Math.round(p.lat * 10) / 10, lng: Math.round(p.lng * 10) / 10 });

/** What signed-out visitors see of a private event: its kind, date, time and rough area. */
function publicAnchor(a: TripAnchor): TripAnchor {
  const out: TripAnchor = { id: a.id, kind: a.kind, title: anchorLabel(a.kind), date: a.date, location: rough(a.location), private: true };
  if (a.startTime) out.startTime = a.startTime;
  if (a.endTime) out.endTime = a.endTime;
  if (a.area) out.area = a.area;
  return out;
}

/** The shareable plan: no votes, expenses, skips, or booking details beyond status and link. A private event shows only its kind, date and rough area. */
export function publicDoc(t: Trip): TripDoc {
  // Ratings and blurbs are public text: only clean ones go out.
  const { id, authorId, visibility, publishedAt, slug, forkedFromId, members, editedAt, ...doc } = cleanTripText(cleanOutcomes(t));
  void [id, authorId, visibility, publishedAt, slug, forkedFromId, members, editedAt];
  // Whether the plan is locked is the group's business, kept in the private half.
  delete doc.lockedAt;
  const hide = doc.anchor && anchorIsPrivate(doc.anchor) ? doc.anchor : undefined;
  return {
    ...doc,
    ...(hide ? { anchor: publicAnchor(hide) } : {}),
    votes: [],
    expenses: [],
    days: doc.days.map((d) => ({
      ...d,
      ...(hide && d.date === hide.date && d.title === hide.title ? { title: anchorLabel(hide.kind) } : {}),
      // Where the travelers live stays private.
      stops: d.stops.filter((s) => !s.homeTravel).map((s) => {
        const out: Trip['days'][number]['stops'][number] = { ...s, skippedBy: [], booking: publicBooking(s.booking) };
        // What each traveler paid goes out only when the author chose to share it.
        delete out.paid;
        const paid = doc.sharePaid ? paidEach(t, s) : undefined;
        if (paid) out.paid = paid;
        if (hide && s.anchorId === hide.id) {
          delete out.notes;
          out.title = anchorLabel(hide.kind);
          out.location = rough(s.location);
        }
        return out;
      }),
    })),
  };
}

function publicBooking(b: Booking): Booking {
  const out: Booking = { status: b.status };
  if (b.provider !== undefined) out.provider = b.provider;
  if (b.url !== undefined) out.url = b.url;
  return out;
}

export function privateDoc(t: Trip): PrivateDoc {
  const hide = t.anchor && anchorIsPrivate(t.anchor) ? t.anchor : undefined;
  const stops: PrivateDoc['stops'] = {};
  const homeStops: NonNullable<PrivateDoc['homeStops']> = [];
  for (const d of t.days)
    d.stops.forEach((s, at) => {
      if (s.homeTravel) homeStops.push({ dayId: d.id, at, stop: s });
    });
  for (const d of t.days)
    for (const s of d.stops) {
      if (s.homeTravel) continue;
      stops[s.id] = { skippedBy: s.skippedBy, booking: s.booking };
      if (hide && s.anchorId === hide.id) {
        stops[s.id].anchor = { title: s.title, location: s.location, ...(s.notes ? { notes: s.notes } : {}) };
      }
    }
  return {
    votes: t.votes,
    expenses: t.expenses,
    stops,
    ...(hide ? { anchor: hide } : {}),
    ...(homeStops.length ? { homeStops } : {}),
    ...(t.lockedAt ? { lockedAt: t.lockedAt } : {}),
  };
}

export type TripRow = {
  id: string;
  author_id: string;
  visibility: Trip['visibility'];
  published_at: string | null;
  slug?: string | null;
  forked_from_id: string | null;
  doc: TripDoc;
  version: number;
  /** When the row last changed. */
  updated_at?: string | null;
  trip_members?: { user_id: string; role: Trip['members'][number]['role'] }[];
  /** Present only for members (row-level security hides it from everyone else). */
  trip_private?: { doc: Partial<PrivateDoc> } | { doc: Partial<PrivateDoc> }[] | null;
};

/** Put a member's flights to and from home back where they were. */
function withHomeStops(dayId: string, stops: Stop[], home: PrivateDoc['homeStops']): Stop[] {
  const mine = (Array.isArray(home) ? home : []).filter((h) => h?.dayId === dayId && h.stop?.homeTravel === true);
  if (!mine.length) return stops;
  const out = stops.filter((s) => !s.homeTravel);
  for (const h of [...mine].sort((a, b) => a.at - b.at)) out.splice(Math.min(Math.max(0, h.at), out.length), 0, h.stop);
  return out;
}

/** A trip from a database row. Loaded ratings and blurbs are untrusted too, so they're cleaned. */
export function fromRow(r: TripRow): Trip {
  const t = cleanOutcomes(cleanTripText(rowToTrip(r)));
  // The row's own time, never one written into the document.
  delete t.editedAt;
  if (r.updated_at) t.editedAt = r.updated_at;
  return t;
}

function rowToTrip(r: TripRow): Trip {
  const members = (r.trip_members ?? []).map((m) => ({ userId: m.user_id, role: m.role }));
  // Public trips viewed by non-members don't expose the member list.
  if (!members.some((m) => m.userId === r.author_id)) members.unshift({ userId: r.author_id, role: 'owner' });
  const privRow = Array.isArray(r.trip_private) ? r.trip_private[0] : r.trip_private;
  const priv = privRow?.doc ?? {};
  // Members get the private event's real name, venue and pin back.
  const anchor = priv.anchor ?? r.doc.anchor;
  return {
    ...r.doc,
    ...(anchor ? { anchor } : {}),
    days: r.doc.days.map((d) => ({
      ...d,
      ...(priv.anchor && r.doc.anchor && d.date === priv.anchor.date && d.title === anchorLabel(priv.anchor.kind)
        ? { title: priv.anchor.title }
        : {}),
      stops: withHomeStops(d.id, d.stops, priv.homeStops).map((s) => {
        if (s.homeTravel) return s;
        const p = priv.stops?.[s.id];
        return {
          ...s,
          ...(p?.anchor ? { title: p.anchor.title, location: p.anchor.location } : {}),
          ...(p?.anchor?.notes ? { notes: p.anchor.notes } : {}),
          skippedBy: p?.skippedBy ?? [],
          booking: p?.booking ?? publicBooking(s.booking ?? { status: 'not_needed' }),
        };
      }),
    })),
    votes: priv.votes ?? [],
    expenses: priv.expenses ?? [],
    ...(typeof priv.lockedAt === 'string' ? { lockedAt: priv.lockedAt } : {}),
    id: r.id,
    authorId: r.author_id,
    visibility: r.visibility,
    publishedAt: r.published_at ? r.published_at.slice(0, 10) : undefined,
    ...(r.slug ? { slug: r.slug } : {}),
    forkedFromId: r.forked_from_id ?? undefined,
    members,
  };
}

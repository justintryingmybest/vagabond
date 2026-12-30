/**
 * Pure trip edits shared by the demo store and the cloud store. Each returns a
 * new Trip, so the cloud store can re-apply an edit to a fresher copy of the
 * trip when a friend saved first.
 */
import { addDays } from './dates.ts';
import type { Booking, Trip } from './types.ts';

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

export function swapDays(t: Trip, dayA: string, dayB: string): Trip {
  const a = t.days.find((d) => d.id === dayA);
  const b = t.days.find((d) => d.id === dayB);
  if (!a || !b) return t;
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
   * Stops to add to the copy, such as the traveler's own flights. A stop that
   * `replaces` others takes the place of the first one; otherwise it goes in
   * by start time. If its day was left out, it moves to the next kept day.
   */
  addStops?: AddedStop[];
};

export type AddedStop = { dayId: string; stop: StopT; replaces?: string[] };

/** A private copy of a trip for `me`. Keeps the plan, not the group's personal state. */
export function forkTrip(src: Trip, id: string, me: string, opts: ForkOptions = {}): Trip {
  const shift = opts.startDate ? daysBetween(src.startDate, opts.startDate) : 0;
  const added = opts.addStops ?? [];
  const drop = new Set([...(opts.dropStopIds ?? []), ...added.flatMap((a) => a.replaces ?? [])]);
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
    authorId: me,
    members: [{ userId: me, role: 'owner' }],
    votes: [],
    expenses: [],
  };
  const dropDays = new Set(opts.dropDayIds ?? []);
  const kept = copy.days.filter((d) => !dropDays.has(d.id));
  const days = kept.length ? kept : copy.days;
  // With days left out, the rest run on from the start date so the trip gets shorter.
  const compact = days.length < copy.days.length;
  if (compact) copy.endDate = addDays(copy.startDate, days.length - 1);
  copy.days = days.map((d, i) => ({
    ...d,
    date: compact ? addDays(copy.startDate, i) : addDays(d.date, shift),
    // Photos are the author's memories, so they stay with the original.
    stops: d.stops.filter((s) => !drop.has(s.id)).map(({ photos, ...s }) => {
      void photos;
      return {
        ...s,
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
  return copy;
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
export type TripColumns = Pick<Trip, 'id' | 'authorId' | 'visibility' | 'publishedAt' | 'slug' | 'forkedFromId' | 'members'>;
export type TripDoc = Omit<Trip, keyof TripColumns>;

/** What only members of a trip can read (the `trip_private` table). */
export type PrivateDoc = {
  votes: Trip['votes'];
  expenses: Trip['expenses'];
  stops: Record<string, { skippedBy: string[]; booking: Booking }>;
};

/** The shareable plan: no votes, expenses, skips, or booking details beyond status and link. */
export function publicDoc(t: Trip): TripDoc {
  const { id, authorId, visibility, publishedAt, slug, forkedFromId, members, ...doc } = t;
  void [id, authorId, visibility, publishedAt, slug, forkedFromId, members];
  return {
    ...doc,
    votes: [],
    expenses: [],
    days: doc.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => ({
        ...s,
        skippedBy: [],
        booking: publicBooking(s.booking),
      })),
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
  const stops: PrivateDoc['stops'] = {};
  for (const d of t.days) for (const s of d.stops) stops[s.id] = { skippedBy: s.skippedBy, booking: s.booking };
  return { votes: t.votes, expenses: t.expenses, stops };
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
  trip_members?: { user_id: string; role: Trip['members'][number]['role'] }[];
  /** Present only for members (row-level security hides it from everyone else). */
  trip_private?: { doc: Partial<PrivateDoc> } | { doc: Partial<PrivateDoc> }[] | null;
};

export function fromRow(r: TripRow): Trip {
  const members = (r.trip_members ?? []).map((m) => ({ userId: m.user_id, role: m.role }));
  // Public trips viewed by non-members don't expose the member list.
  if (!members.some((m) => m.userId === r.author_id)) members.unshift({ userId: r.author_id, role: 'owner' });
  const privRow = Array.isArray(r.trip_private) ? r.trip_private[0] : r.trip_private;
  const priv = privRow?.doc ?? {};
  return {
    ...r.doc,
    days: r.doc.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        const p = priv.stops?.[s.id];
        return {
          ...s,
          skippedBy: p?.skippedBy ?? [],
          booking: p?.booking ?? publicBooking(s.booking ?? { status: 'not_needed' }),
        };
      }),
    })),
    votes: priv.votes ?? [],
    expenses: priv.expenses ?? [],
    id: r.id,
    authorId: r.author_id,
    visibility: r.visibility,
    publishedAt: r.published_at ? r.published_at.slice(0, 10) : undefined,
    ...(r.slug ? { slug: r.slug } : {}),
    forkedFromId: r.forked_from_id ?? undefined,
    members,
  };
}

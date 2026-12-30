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
};

/** A private copy of a trip for `me`. Keeps the plan, not the group's personal state. */
export function forkTrip(src: Trip, id: string, me: string, opts: ForkOptions = {}): Trip {
  const shift = opts.startDate ? daysBetween(src.startDate, opts.startDate) : 0;
  const drop = new Set(opts.dropStopIds ?? []);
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
  copy.days = copy.days.map((d) => ({
    ...d,
    date: addDays(d.date, shift),
    stops: d.stops.filter((s) => !drop.has(s.id)).map((s) => ({
      ...s,
      skippedBy: [],
      booking: {
        status: s.booking.status === 'not_needed' ? 'not_needed' : 'to_book',
        url: s.booking.url,
        provider: s.booking.provider,
      },
    })),
  }));
  return copy;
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

/** Fields stored as table columns rather than inside the trip document. */
export type TripColumns = Pick<Trip, 'id' | 'authorId' | 'visibility' | 'publishedAt' | 'slug' | 'forkedFromId' | 'members'>;
export type TripDoc = Omit<Trip, keyof TripColumns>;

export function toDoc(t: Trip): TripDoc {
  const { id, authorId, visibility, publishedAt, slug, forkedFromId, members, ...doc } = t;
  void [id, authorId, visibility, publishedAt, slug, forkedFromId, members];
  return doc;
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
};

export function fromRow(r: TripRow): Trip {
  const members = (r.trip_members ?? []).map((m) => ({ userId: m.user_id, role: m.role }));
  // Public trips viewed by non-members don't expose the member list.
  if (!members.some((m) => m.userId === r.author_id)) members.unshift({ userId: r.author_id, role: 'owner' });
  return {
    ...r.doc,
    votes: r.doc.votes ?? [],
    expenses: r.doc.expenses ?? [],
    id: r.id,
    authorId: r.author_id,
    visibility: r.visibility,
    publishedAt: r.published_at ? r.published_at.slice(0, 10) : undefined,
    ...(r.slug ? { slug: r.slug } : {}),
    forkedFromId: r.forked_from_id ?? undefined,
    members,
  };
}

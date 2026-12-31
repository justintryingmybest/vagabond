/**
 * Trip store. Two backends behind one interface, so screens don't care which
 * is in use:
 * - Demo: sample trips kept in memory, for visitors who aren't signed in (and
 *   always without Supabase settings). Trips the visitor makes are also kept
 *   on the device and move into their account when they sign in.
 * - Cloud: the signed-in user's trips in Supabase, kept live with realtime.
 *   Edits show at once and save in the background; if a friend saved the same
 *   trip first, the edit is re-applied on top of their version.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { loadCarried, returnCarried, saveCarried, takeCarried, VISITOR_ID } from '@/lib/carry-over';
import { supabase } from '@/lib/supabase';
import { siteUrl } from '@/lib/supabase-config';
import * as ops from '@/lib/trip-ops';
import { unpublished } from '@/lib/draft';
import { forgetOffline } from '@/lib/offline-trip';
import { addStopPhoto, setOutcome } from '@/lib/outcome';
import { pieceForkOptions, pieceTitle, setForkNote, takeInto, type PiecePick, type PieceTarget } from '@/lib/pieces';
import { setSharePaid, setStopCost, setStopDuration, setSuitedFor } from '@/lib/prices';
import { setDayBlurb, setReview, setTripBlurb } from '@/lib/review';
import { cleanBio } from '@/lib/social';
import {
  addSuggestion,
  cleanAnswers,
  closeVote,
  groupView,
  setTripDates,
  splitUp,
  startVote,
  type GroupPlan,
  type PlanAnswers,
  type SuggestedStop,
  type Suggestion,
} from '@/lib/group';
import { setTravelMode } from '@/lib/travel';
import type { Booking, CostEstimate, RecapSettings, Stop, StopOutcome, StopReview, TravelMode, Trip, TripAudience, User } from '@/lib/types';

import { useAuth } from './auth';
import { fetchGroupPlan, fetchInvitePreview, rpc, type InvitePreview } from './group-api';
import { CURRENT_USER_ID, seedForkCounts, seedGroups, seedRecentForks, seedTrips, users as seedUsers, type DemoGroup } from './seed';

type TripStore = {
  /** Trips are saved to the cloud for a signed-in user. */
  cloud: boolean;
  /** First load from the cloud hasn't finished. */
  loading: boolean;
  /** Last save or load problem, shown to the user. */
  syncError: string | null;
  /** Trips a visitor has made that will move into their account when they sign in. */
  carried: number;
  /** One-off news to show, e.g. that a visitor's trips moved into their new account. */
  notice: string | null;
  dismissNotice: () => void;
  currentUserId: string;
  me: User;
  users: User[];
  updateMe: (patch: Partial<Omit<User, 'id'>>) => void;
  trips: Trip[];
  forkCounts: Record<string, number>;
  /** Forks in the last 7 days. */
  recentForks: Record<string, number>;
  getTrip: (id: string) => Trip | undefined;
  userName: (id: string) => string;
  /** Toggle the current user's opt-out of a stop. */
  toggleSkip: (tripId: string, stopId: string) => void;
  updateBooking: (tripId: string, stopId: string, patch: Partial<Booking>) => void;
  /** Rate a stop for the trip (stars, must do or skippable, short note). Undefined clears it. */
  setReview: (tripId: string, stopId: string, review: StopReview | undefined) => void;
  /** What really happened at a stop: did it, skipped it, swapped it. Undefined clears it. */
  setOutcome: (tripId: string, stopId: string, outcome: StopOutcome | undefined) => void;
  /** Add one of the traveler's uploaded photos to a stop. */
  addStopPhoto: (tripId: string, stopId: string, ref: string) => void;
  /** How the travelers get to a stop from the one before. Undefined goes back to TripFork's guess. */
  setTravelMode: (tripId: string, stopId: string, mode: TravelMode | undefined) => void;
  /** A blurb about a day, for people who fork the trip. Empty clears it. */
  setDayBlurb: (tripId: string, dayId: string, text: string) => void;
  /** A blurb about the whole trip. Empty clears it. */
  setTripBlurb: (tripId: string, text: string) => void;
  /** A stop's estimated cost. Undefined clears it. */
  setStopCost: (tripId: string, stopId: string, cost: CostEstimate | undefined) => void;
  /** How long a stop takes, in minutes. Undefined clears it. */
  setStopDuration: (tripId: string, stopId: string, minutes: number | undefined) => void;
  /** Who the trip suited. */
  setSuitedFor: (tripId: string, list: TripAudience[]) => void;
  /** Author only: show what each traveler paid on the public page. */
  setSharePaid: (tripId: string, on: boolean) => void;
  castVote: (tripId: string, voteId: string, optionId: string) => void;
  publish: (tripId: string) => void;
  /** Take a published trip down and make it a draft again (author only). Its link stops working. */
  unpublish: (tripId: string) => void;
  /** The author's choices for the recap on the trip's public page. */
  setRecap: (tripId: string, recap: RecapSettings) => void;
  /**
   * Copy a published trip into a new private trip owned by the current user.
   * Takes the trip itself too, for public trips opened from a link that
   * aren't in this list.
   */
  fork: (src: Trip | string, opts?: ops.ForkOptions) => string | undefined;
  /**
   * Take one stop, or whole days, of someone's published trip, credited to
   * them: into a new trip of yours (a fork of just those pieces), or into one
   * of your trips. Returns the trip's id.
   */
  takePieces: (src: Trip, authorName: string, pick: PiecePick, into: TakeInto) => string | undefined;
  /** On a fork: a note to the original traveler, shown under their trip once yours is published. Empty clears it. */
  setForkNote: (tripId: string, text: string) => void;
  /** Add a new trip (e.g. from a proposal) owned by the current user. */
  addTrip: (trip: Omit<Trip, 'id' | 'authorId' | 'members'>) => string;
  /** Add a stop to the end of a day. */
  addStop: (tripId: string, dayId: string, stop: Stop) => void;
  /** Swap the plans (stops and titles) of two days, keeping their dates. */
  swapDays: (tripId: string, dayA: string, dayB: string) => void;
  /** Link that lets friends join a trip. Null in demo mode. */
  inviteLink: (tripId: string) => Promise<string | null>;
  /** Make earlier invite links stop working and return a new one (trip author only). */
  resetInvite: (tripId: string) => Promise<string | null>;
  /** Report someone else's public trip (spam, scams, unsafe or offensive). Three reports hide it for review. */
  reportTrip: (tripId: string, reason: string) => Promise<void>;
  /** Join a trip from an invite code. Returns the trip id. */
  joinTrip: (code: string) => Promise<string>;

  // Planning together (src/lib/group.ts) ---------------------------------------
  /** Goes up whenever friends' changes arrive, so screens can fetch group plans again. */
  rev: number;
  /** What the group sees: everyone's dates and interests, the shared budget, suggestions. */
  groupPlan: (tripId: string) => Promise<GroupPlan>;
  /** Save the current user's own answers. */
  saveAnswers: (tripId: string, answers: PlanAnswers) => Promise<void>;
  /** Organizer only: a friend can edit the plan, or only suggest. */
  setMemberRole: (tripId: string, userId: string, role: 'editor' | 'viewer') => Promise<void>;
  suggestStop: (tripId: string, dayId: string, stop: SuggestedStop, insteadOf?: string) => Promise<void>;
  voteSuggestion: (tripId: string, suggestionId: string, vote: 'up' | 'down' | 'none') => Promise<void>;
  /** Put a suggestion in the plan, split up around it, or dismiss it. */
  resolveSuggestion: (tripId: string, s: Suggestion, how: 'add' | 'split' | 'dismiss') => Promise<void>;
  /** Give the trip new dates. Throws when they don't fit the plan. */
  setTripDates: (tripId: string, start: string, end: string) => void;
  /** Start a quick vote. Throws without a question and two options. */
  startVote: (tripId: string, question: string, options: string[], dayId?: string) => void;
  closeVote: (tripId: string, voteId: string) => void;
  /** Organizer: lock the plan, or open it again. */
  lockPlan: (tripId: string, on: boolean) => void;
  /** Fill a group trip with a suggested itinerary. */
  planInto: (tripId: string, plan: PlanInto) => void;
  /** What an invite link shows before joining. Null when the link doesn't work. */
  invitePreview: (code: string) => Promise<InvitePreview | null>;
};

export type PlanInto = Pick<Trip, 'destination' | 'country' | 'startDate' | 'endDate' | 'days'> & Pick<Partial<Trip>, 'anchor' | 'forkedFromId'>;

/** The invite code the demo uses to show what a friend sees. */
export const DEMO_INVITE = 'demo';

/** Edits that work the same in both stores. */
function sharedGroupOps(
  edit: (tripId: string, fn: (t: Trip) => Trip) => void,
  get: (tripId: string) => Trip | undefined,
  me: string,
): Pick<TripStore, 'setTripDates' | 'startVote' | 'closeVote' | 'lockPlan' | 'planInto'> {
  return {
    setTripDates: (tripId, start, end) => {
      const t = get(tripId);
      if (!t) return;
      const idBase = `d-${ops.uuid().slice(0, 8)}`;
      setTripDates(t, start, end, idBase); // throws now if they don't fit
      edit(tripId, (x) => setTripDates(x, start, end, idBase));
    },
    startVote: (tripId, question, options, dayId) => {
      const t = get(tripId);
      if (!t) return;
      const vote = { id: `v-${ops.uuid().slice(0, 8)}`, question, options, dayId, by: me };
      startVote(t, vote);
      edit(tripId, (x) => startVote(x, vote));
    },
    closeVote: (tripId, voteId) => edit(tripId, (t) => closeVote(t, voteId)),
    lockPlan: (tripId, on) => {
      const at = new Date().toISOString();
      edit(tripId, (t) => {
        const out = { ...t, lockedAt: on ? at : undefined };
        if (!on) delete out.lockedAt;
        return out;
      });
    },
    planInto: (tripId, plan) =>
      edit(tripId, (t) => {
        const out: Trip = { ...t, ...plan };
        delete out.roughMonth;
        return out;
      }),
  };
}

/** The edit a suggestion makes to the plan. Ids are made once, so a re-applied save matches. */
function suggestionEdit(s: Suggestion, how: 'add' | 'split') {
  const id = `s-${ops.uuid().slice(0, 13)}`;
  return (t: Trip) => (how === 'add' ? addSuggestion(t, s, id) : splitUp(t, s, id));
}

/** Where taken pieces go: a new trip, or one of yours. */
export type TakeInto = { newTrip: { title?: string; startDate?: string } } | { tripId: string; target: PieceTarget };

const Ctx = createContext<TripStore | null>(null);

/** Take pieces with the store's own fork and edit, so both stores do it the same way. */
function takePiecesVia(
  v: TripStore,
  edit: (tripId: string, fn: (t: Trip) => Trip) => void,
  src: Trip,
  authorName: string,
  pick: PiecePick,
  into: TakeInto,
): string | undefined {
  if ('newTrip' in into) {
    return v.fork(src, {
      ...pieceForkOptions(src, pick),
      authorName,
      title: into.newTrip.title?.trim() || pieceTitle(src, pick),
      ...(into.newTrip.startDate ? { startDate: into.newTrip.startDate } : {}),
    });
  }
  // Made once, so a save that's re-applied to a fresher copy gives the same ids.
  const idBase = `p-${ops.uuid().slice(0, 13)}`;
  edit(into.tripId, (t) => takeInto(t, src, authorName, pick, into.target, idBase));
  return into.tripId;
}

export function TripStoreProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const userId = auth.session?.user.id;
  if (supabase && userId) {
    // Remount on account switch so nothing leaks between accounts.
    return (
      <CloudStore key={userId} userId={userId} email={auth.session?.user.email}>
        {children}
      </CloudStore>
    );
  }
  return <DemoStore>{children}</DemoStore>;
}

export function useTrips(): TripStore {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTrips must be used inside TripStoreProvider');
  return v;
}

/** Public trip link, tripfork.app/t/<slug>, viewable by anyone once the trip is published. */
export const tripLink = (trip: Pick<Trip, 'id' | 'slug'>) => `${siteUrl}/t/${trip.slug ?? trip.id}`;

/** Find a trip by its link name or id. */
export const findTrip = (trips: Trip[], key: string) => trips.find((t) => t.slug === key || t.id === key);

const published = (t: Trip): Trip => ({
  ...t,
  visibility: 'public',
  publishedAt: t.publishedAt ?? today(),
  slug: t.slug ?? ops.makeSlug(t.title, t.id),
});

const seedName = (id: string) => seedUsers.find((u) => u.id === id)?.name;

// Demo -----------------------------------------------------------------------

const seedIds = new Set(seedTrips.map((t) => t.id));

/** One of the built-in trips a visitor can try things on. Changes to it aren't kept. */
export const isSampleTrip = (id: string) => seedIds.has(id);

function DemoStore({ children }: { children: ReactNode }) {
  // The visitor's own trips from an earlier visit, then the samples.
  const [trips, setTrips] = useState<Trip[]>(() => [...loadCarried(), ...seedTrips]);
  const own = useMemo(() => trips.filter((t) => !seedIds.has(t.id) && t.authorId === CURRENT_USER_ID), [trips]);
  // Keep them on the device so a reload, or the tab that opens from the sign-up email, still has them.
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return; // nothing has changed yet; don't put back what another tab just moved
    }
    saveCarried(own);
  }, [own]);
  const [forkCounts, setForkCounts] = useState(seedForkCounts);
  const [recentForks, setRecentForks] = useState(seedRecentForks);
  const [users, setUsers] = useState<User[]>(seedUsers);
  const [groups, setGroups] = useState<Record<string, DemoGroup>>(seedGroups);
  const [rev, setRev] = useState(0);
  const me = CURRENT_USER_ID;
  const editGroup = useCallback((tripId: string, fn: (g: DemoGroup) => DemoGroup) => {
    setGroups((all) => ({ ...all, [tripId]: fn(all[tripId] ?? { answers: {}, suggestions: [] }) }));
    setRev((r) => r + 1);
  }, []);

  const editTrip = useCallback((tripId: string, fn: (t: Trip) => Trip) => {
    setTrips((all) => all.map((t) => (t.id === tripId ? { ...fn(t), editedAt: now() } : t)));
  }, []);

  const value = useMemo<TripStore>(
    () => {
      const v: TripStore = {
      cloud: false,
      loading: false,
      syncError: null,
      carried: own.length,
      notice: null,
      dismissNotice: () => {},
      currentUserId: me,
      me: users.find((u) => u.id === me)!,
      users,
      updateMe: (patch) => setUsers((all) => all.map((u) => (u.id === me ? { ...u, ...patch } : u))),
      trips,
      forkCounts,
      recentForks,
      getTrip: (id) => trips.find((t) => t.id === id),
      userName: (id) => seedName(id) ?? 'Someone',
      toggleSkip: (tripId, stopId) => editTrip(tripId, (t) => ops.toggleSkip(t, stopId, me)),
      updateBooking: (tripId, stopId, patch) => editTrip(tripId, (t) => ops.updateBooking(t, stopId, patch)),
      setReview: (tripId, stopId, review) => editTrip(tripId, (t) => setReview(t, stopId, review)),
      setOutcome: (tripId, stopId, outcome) => editTrip(tripId, (t) => setOutcome(t, stopId, outcome)),
      addStopPhoto: (tripId, stopId, ref) => editTrip(tripId, (t) => addStopPhoto(t, stopId, ref)),
      setTravelMode: (tripId, stopId, mode) => editTrip(tripId, (t) => setTravelMode(t, stopId, mode)),
      setDayBlurb: (tripId, dayId, text) => editTrip(tripId, (t) => setDayBlurb(t, dayId, text)),
      setTripBlurb: (tripId, text) => editTrip(tripId, (t) => setTripBlurb(t, text)),
      setForkNote: (tripId, text) => editTrip(tripId, (t) => setForkNote(t, text)),
      setStopCost: (tripId, stopId, cost) => editTrip(tripId, (t) => setStopCost(t, stopId, cost)),
      setSuitedFor: (tripId, list) => editTrip(tripId, (t) => setSuitedFor(t, list)),
      setStopDuration: (tripId, stopId, minutes) => editTrip(tripId, (t) => setStopDuration(t, stopId, minutes)),
      setSharePaid: (tripId, on) => editTrip(tripId, (t) => setSharePaid(t, on, me)),
      castVote: (tripId, voteId, optionId) => editTrip(tripId, (t) => ops.castVote(t, voteId, optionId, me)),
      publish: (tripId) => editTrip(tripId, published),
      unpublish: (tripId) => editTrip(tripId, unpublished),
      setRecap: (tripId, recap) => editTrip(tripId, (t) => ({ ...t, recap })),
      fork: (from, opts) => {
        const src = typeof from === 'string' ? trips.find((t) => t.id === from) : from;
        if (!src) return undefined;
        const copy = { ...ops.forkTrip(src, ops.uuid(), me, opts), editedAt: now() };
        setTrips((all) => [copy, ...all]);
        setForkCounts((c) => ({ ...c, [src.id]: (c[src.id] ?? 0) + 1 }));
        setRecentForks((c) => ({ ...c, [src.id]: (c[src.id] ?? 0) + 1 }));
        return copy.id;
      },
      addTrip: (input) => {
        const id = ops.uuid();
        setTrips((all) => [{ ...input, id, authorId: me, members: [{ userId: me, role: 'owner' }], editedAt: now() }, ...all]);
        return id;
      },
      addStop: (tripId, dayId, stop) => editTrip(tripId, (t) => ops.addStop(t, dayId, stop)),
      swapDays: (tripId, dayA, dayB) => editTrip(tripId, (t) => ops.swapDays(t, dayA, dayB)),
      inviteLink: async () => null,
      resetInvite: async () => null,
      reportTrip: async () => {
        throw new Error('Sign in to report a trip.');
      },
      joinTrip: async () => {
        throw new Error('Sign in to join a friend’s trip.');
      },
      takePieces: (src, authorName, pick, into) => takePiecesVia(v, editTrip, src, authorName, pick, into),
      rev,
      groupPlan: async (tripId) => {
        const t = trips.find((x) => x.id === tripId);
        const g = groups[tripId] ?? { answers: {}, suggestions: [] };
        return groupView(t?.members.map((m) => m.userId) ?? [me], g.answers, me, g.suggestions);
      },
      saveAnswers: async (tripId, answers) =>
        editGroup(tripId, (g) => ({ ...g, answers: { ...g.answers, [me]: cleanAnswers(answers) } })),
      setMemberRole: async (tripId, userId, role) =>
        editTrip(tripId, (t) => ({
          ...t,
          members: t.members.map((m) => (m.userId === userId && m.role !== 'owner' ? { ...m, role } : m)),
        })),
      suggestStop: async (tripId, dayId, stop, insteadOf) =>
        editGroup(tripId, (g) => ({
          ...g,
          suggestions: [
            ...g.suggestions,
            { id: ops.uuid(), byId: me, dayId, stop, ...(insteadOf ? { insteadOf } : {}), up: [me], down: [], status: 'open', createdAt: now() },
          ],
        })),
      voteSuggestion: async (tripId, id, vote) =>
        editGroup(tripId, (g) => ({
          ...g,
          suggestions: g.suggestions.map((x) =>
            x.id !== id
              ? x
              : {
                  ...x,
                  up: [...x.up.filter((u) => u !== me), ...(vote === 'up' ? [me] : [])],
                  down: [...x.down.filter((u) => u !== me), ...(vote === 'down' ? [me] : [])],
                },
          ),
        })),
      resolveSuggestion: async (tripId, sg, how) => {
        if (how !== 'dismiss') editTrip(tripId, suggestionEdit(sg, how));
        editGroup(tripId, (g) => ({
          ...g,
          suggestions: g.suggestions.map((x) => (x.id === sg.id ? { ...x, status: how === 'dismiss' ? 'dismissed' : 'added' } : x)),
        }));
      },
      setTripDates: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), me).setTripDates(...a),
      startVote: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), me).startVote(...a),
      closeVote: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), me).closeVote(...a),
      lockPlan: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), me).lockPlan(...a),
      planInto: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), me).planInto(...a),
      invitePreview: async (code) => {
        const t = code === DEMO_INVITE ? trips.find((x) => x.id === 't-lisbon') : undefined;
        if (!t) return null;
        return {
          title: t.title,
          destination: t.destination,
          coverEmoji: t.coverEmoji,
          startDate: t.startDate,
          organizer: 'Justin',
          people: t.members.map((m) => (m.userId === me ? 'Justin' : (seedName(m.userId) ?? 'Someone'))),
        };
      },
    };
      return v;
    },
    [trips, own, forkCounts, recentForks, users, me, editTrip, groups, rev, editGroup],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Cloud ----------------------------------------------------------------------

/** The app's built-in example trips, shown in Discover alongside real ones. */
const featured = seedTrips.filter((t) => t.visibility === 'public' && t.publishedAt);

type Prefs = Partial<Pick<User, 'interests' | 'lodging' | 'loyalty'>>;
type ProfileRow = { id: string; handle: string; name: string; bio?: string | null; prefs?: Prefs | null };

const toUser = (p: ProfileRow): User => ({
  id: p.id,
  name: p.name,
  handle: p.handle,
  bio: p.bio ?? '',
  interests: p.prefs?.interests ?? [],
  lodging: p.prefs?.lodging ?? 'any',
  loyalty: p.prefs?.loyalty ?? [],
});

const TRIP_SELECT =
  'id, author_id, visibility, published_at, slug, forked_from_id, doc, version, updated_at, trip_members(user_id, role), trip_private(doc)';

function CloudStore({ userId, email, children }: { userId: string; email?: string; children: ReactNode }) {
  const db = supabase!;
  const [trips, setTrips] = useState<Trip[]>([]);
  const [profiles, setProfiles] = useState<User[]>([]);
  const [stats, setStats] = useState<{ total: Record<string, number>; recent: Record<string, number> }>({
    total: {},
    recent: {},
  });
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  // Last saved copy of each trip and its version, which edits are applied to.
  const server = useRef(new Map<string, { trip: Trip; version: number }>());
  // Saves run one at a time per trip.
  const queue = useRef(new Map<string, Promise<unknown>>());

  const load = useCallback(async () => {
    const [tripsRes, statsRes] = await Promise.all([
      db.from('trips').select(TRIP_SELECT).order('updated_at', { ascending: false }).limit(300),
      db.rpc('fork_stats'),
    ]);
    if (tripsRes.error) {
      setSyncError(`Couldn’t load trips: ${tripsRes.error.message}`);
      setLoading(false);
      return;
    }
    const rows = tripsRes.data as unknown as ops.TripRow[];
    const loaded = rows.map(ops.fromRow);
    server.current = new Map(rows.map((r, i) => [r.id, { trip: loaded[i], version: r.version }]));
    setTrips(loaded);

    const ids = new Set([userId]);
    for (const t of loaded) {
      ids.add(t.authorId);
      t.members.forEach((m) => ids.add(m.userId));
    }
    // Other people's preferences aren't readable; only your own, via my_prefs().
    const [withBio, prefsRes] = await Promise.all([
      db.from('profiles').select('id, handle, name, bio').in('id', [...ids]),
      db.rpc('my_prefs'),
    ]);
    // Before migration 0010 there's no bio column.
    const profRes: { data: unknown; error: unknown } = withBio.error
      ? await db.from('profiles').select('id, handle, name').in('id', [...ids])
      : withBio;
    if (!profRes.error) {
      const myPrefs = (prefsRes.data ?? {}) as Prefs;
      setProfiles(
        (profRes.data as ProfileRow[]).map((p) => toUser(p.id === userId ? { ...p, prefs: myPrefs } : p)),
      );
    }

    if (!statsRes.error) {
      const total: Record<string, number> = {};
      const recent: Record<string, number> = {};
      for (const r of statsRes.data as { trip_id: string; total: number; recent: number }[]) {
        total[r.trip_id] = r.total;
        recent[r.trip_id] = r.recent;
      }
      setStats({ total, recent });
    }
    setSyncError(null);
    setLoading(false);
    setRev((r) => r + 1);
  }, [db, userId]);

  // Load, then reload whenever a trip we can see changes.
  useEffect(() => {
    // First load right after the effect, not inside it, so its state updates don't cascade.
    let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(load, 0);
    const reload = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const channel: RealtimeChannel = db
      .channel(`trips-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_private' }, reload)
      .subscribe();
    return () => {
      clearTimeout(timer);
      db.removeChannel(channel);
    };
  }, [db, load, userId]);

  const enqueue = useCallback((tripId: string, job: () => Promise<void>) => {
    const prev = queue.current.get(tripId) ?? Promise.resolve();
    const next = prev.then(job).catch((e: unknown) => setSyncError(`Couldn’t save: ${String((e as Error)?.message ?? e)}`));
    queue.current.set(tripId, next);
  }, []);

  /** Apply an edit now, then save it, re-applying on a fresher copy if someone else saved first. */
  const editTrip = useCallback(
    (tripId: string, fn: (t: Trip) => Trip) => {
      if (featured.some((f) => f.id === tripId)) return; // built-in examples are read-only
      setTrips((all) => all.map((t) => (t.id === tripId ? { ...fn(t), editedAt: now() } : t)));
      enqueue(tripId, async () => {
        for (let attempt = 0; attempt < 4; attempt++) {
          const base = server.current.get(tripId);
          if (!base) throw new Error('this trip isn’t saved yet');
          const next = fn(base.trip);
          const changedVisibility =
            next.visibility !== base.trip.visibility || next.publishedAt !== base.trip.publishedAt;
          const { data: version, error } = await db.rpc('save_trip', {
            p_id: tripId,
            p_version: base.version,
            p_doc: ops.publicDoc(next),
            p_private: ops.privateDoc(next),
            // Only the author may publish, so send these only when they change.
            p_set_visibility: changedVisibility,
            p_visibility: changedVisibility ? next.visibility : null,
            p_published_at: changedVisibility ? (next.publishedAt ?? null) : null,
            p_slug: changedVisibility ? (next.slug ?? null) : null,
          });
          if (error) throw error;
          if (typeof version === 'number') {
            server.current.set(tripId, { trip: next, version });
            if (attempt > 0) setTrips((all) => all.map((t) => (t.id === tripId ? next : t)));
            return;
          }
          // Someone saved first: fetch their version and try again.
          const fresh = await db.from('trips').select(TRIP_SELECT).eq('id', tripId).single();
          if (fresh.error) throw fresh.error;
          const row = fresh.data as unknown as ops.TripRow;
          server.current.set(tripId, { trip: ops.fromRow(row), version: row.version });
        }
        throw new Error('the trip kept changing; pull to refresh and try again');
      });
    },
    [db, enqueue],
  );

  /** Save a new trip: the row, then its private details. The database checks both. */
  const saveNew = useCallback(
    async (trip: Trip) => {
      const { error } = await db.from('trips').insert({
        id: trip.id,
        author_id: userId,
        visibility: trip.visibility,
        published_at: trip.publishedAt ?? null,
        forked_from_id: trip.forkedFromId ?? null,
        doc: ops.publicDoc(trip),
      });
      if (error) return error;
      // The database creates an empty private row with the trip; fill it in.
      const priv = await db.from('trip_private').update({ doc: ops.privateDoc(trip) }).eq('trip_id', trip.id);
      if (priv.error) return priv.error;
      server.current.set(trip.id, { trip, version: 1 });
      return null;
    },
    [db, userId],
  );

  const insertTrip = useCallback(
    (trip: Trip) => {
      setTrips((all) => [{ ...trip, editedAt: now() }, ...all]);
      enqueue(trip.id, async () => {
        const error = await saveNew(trip);
        if (error) {
          setTrips((all) => all.filter((t) => t.id !== trip.id));
          throw error;
        }
      });
    },
    [enqueue, saveNew],
  );

  // Trips made before signing in (on this device) move into the account once.
  useEffect(() => {
    // What the visitor kept for offline use stays behind; their account keeps its own.
    forgetOffline(VISITOR_ID);
    const carried = takeCarried(userId);
    if (!carried.length) return;
    (async () => {
      let moved = 0;
      const failed: Trip[] = [];
      for (const trip of carried) {
        let error = await saveNew(trip);
        // The trip it was forked from may have been taken down since; keep the trip without the credit.
        if (error && /forked_from_id/.test(error.message) && trip.forkedFromId) {
          trip.forkedFromId = undefined;
          error = await saveNew(trip);
        }
        if (!error) moved++;
        // Already there: another tab moved it first.
        else if (error.code !== '23505') failed.push(trip);
      }
      returnCarried(failed, userId);
      if (moved) {
        setNotice(
          `${moved === 1 ? 'The trip' : `The ${moved} trips`} you made before signing up ${moved === 1 ? 'is' : 'are'} now saved to your account.`,
        );
      }
      if (failed.length) {
        setSyncError(`Couldn’t move ${failed.length === 1 ? 'one of your trips' : `${failed.length} of your trips`} into your account yet. We’ll try again next time you sign in on this device.`);
      }
      await load();
    })();
  }, [userId, saveNew, load]);

  const allTrips = useMemo(() => [...trips, ...featured], [trips]);
  const me = useMemo<User>(
    () =>
      profiles.find((u) => u.id === userId) ?? {
        id: userId,
        name: email?.split('@')[0] ?? 'You',
        handle: email?.split('@')[0] ?? 'you',
        interests: [],
        lodging: 'any',
        loyalty: [],
      },
    [profiles, userId, email],
  );

  const value = useMemo<TripStore>(
    () => {
      const v: TripStore = {
      cloud: true,
      loading,
      syncError,
      carried: 0,
      notice,
      dismissNotice: () => setNotice(null),
      currentUserId: userId,
      me,
      users: profiles.some((u) => u.id === userId) ? profiles : [me, ...profiles],
      updateMe: (patch) => {
        const updated = { ...me, ...patch };
        setProfiles((all) => (all.some((u) => u.id === userId) ? all.map((u) => (u.id === userId ? updated : u)) : [updated, ...all]));
        enqueue(`profile-${userId}`, async () => {
          const { error } = await db
            .from('profiles')
            .update({
              name: updated.name,
              // Sent only when it changes, so other edits work before migration 0010 adds it.
              ...('bio' in patch ? { bio: cleanBio(updated.bio) } : {}),
              prefs: { interests: updated.interests, lodging: updated.lodging, loyalty: updated.loyalty },
            })
            .eq('id', userId);
          if (error) throw error;
        });
      },
      trips: allTrips,
      forkCounts: sumCounts(seedForkCounts, stats.total),
      recentForks: sumCounts(seedRecentForks, stats.recent),
      getTrip: (id) => allTrips.find((t) => t.id === id),
      userName: (id) => (id === userId ? 'You' : (profiles.find((u) => u.id === id)?.name ?? seedName(id) ?? 'Someone')),
      toggleSkip: (tripId, stopId) => editTrip(tripId, (t) => ops.toggleSkip(t, stopId, userId)),
      updateBooking: (tripId, stopId, patch) => editTrip(tripId, (t) => ops.updateBooking(t, stopId, patch)),
      setReview: (tripId, stopId, review) => editTrip(tripId, (t) => setReview(t, stopId, review)),
      setOutcome: (tripId, stopId, outcome) => editTrip(tripId, (t) => setOutcome(t, stopId, outcome)),
      addStopPhoto: (tripId, stopId, ref) => editTrip(tripId, (t) => addStopPhoto(t, stopId, ref)),
      setTravelMode: (tripId, stopId, mode) => editTrip(tripId, (t) => setTravelMode(t, stopId, mode)),
      setDayBlurb: (tripId, dayId, text) => editTrip(tripId, (t) => setDayBlurb(t, dayId, text)),
      setTripBlurb: (tripId, text) => editTrip(tripId, (t) => setTripBlurb(t, text)),
      setForkNote: (tripId, text) => editTrip(tripId, (t) => setForkNote(t, text)),
      setStopCost: (tripId, stopId, cost) => editTrip(tripId, (t) => setStopCost(t, stopId, cost)),
      setSuitedFor: (tripId, list) => editTrip(tripId, (t) => setSuitedFor(t, list)),
      setStopDuration: (tripId, stopId, minutes) => editTrip(tripId, (t) => setStopDuration(t, stopId, minutes)),
      setSharePaid: (tripId, on) => editTrip(tripId, (t) => setSharePaid(t, on, userId)),
      castVote: (tripId, voteId, optionId) => {
        const role = trips.find((t) => t.id === tripId)?.members.find((m) => m.userId === userId)?.role;
        if (role !== 'viewer') return editTrip(tripId, (t) => ops.castVote(t, voteId, optionId, userId));
        // People who can only suggest vote through the database, since they can't save the plan.
        setTrips((all) => all.map((t) => (t.id === tripId ? ops.castVote(t, voteId, optionId, userId) : t)));
        enqueue(tripId, async () => {
          await rpc(db, 'cast_trip_vote', { trip: tripId, vote_id: voteId, option_id: optionId });
        });
      },
      publish: (tripId) => editTrip(tripId, published),
      unpublish: (tripId) => editTrip(tripId, unpublished),
      setRecap: (tripId, recap) => editTrip(tripId, (t) => ({ ...t, recap })),
      fork: (from, opts) => {
        const src = typeof from === 'string' ? allTrips.find((t) => t.id === from) : from;
        if (!src) return undefined;
        const copy = ops.forkTrip(src, ops.uuid(), userId, opts);
        insertTrip(copy);
        return copy.id;
      },
      addTrip: (input) => {
        const id = ops.uuid();
        insertTrip({ ...input, id, authorId: userId, members: [{ userId, role: 'owner' }] });
        return id;
      },
      addStop: (tripId, dayId, stop) => editTrip(tripId, (t) => ops.addStop(t, dayId, stop)),
      swapDays: (tripId, dayA, dayB) => editTrip(tripId, (t) => ops.swapDays(t, dayA, dayB)),
      inviteLink: async (tripId) => {
        await queue.current.get(tripId); // a brand-new trip may still be saving
        const { data, error } = await db.rpc('trip_invite_code', { t: tripId });
        if (error) throw new Error(error.message);
        return `${siteUrl}/join/${data as string}`;
      },
      resetInvite: async (tripId) => {
        const { data, error } = await db.rpc('reset_trip_invite', { t: tripId });
        if (error) throw new Error(error.message);
        return `${siteUrl}/join/${data as string}`;
      },
      reportTrip: async (tripId, reason) => {
        const { error } = await db.rpc('report_trip', { t: tripId, reason: reason.slice(0, 500) });
        if (error) throw new Error(error.message);
      },
      joinTrip: async (code) => {
        const { data, error } = await db.rpc('join_trip', { invite: code });
        if (error) throw new Error(error.message);
        await load();
        return data as string;
      },
      takePieces: (src, authorName, pick, into) => takePiecesVia(v, editTrip, src, authorName, pick, into),
      rev,
      groupPlan: async (tripId) => {
        if (featured.some((f) => f.id === tripId)) return groupView([], {}, userId);
        await queue.current.get(tripId); // a brand-new trip may still be saving
        return fetchGroupPlan(db, tripId);
      },
      saveAnswers: async (tripId, answers) => {
        await queue.current.get(tripId);
        await rpc(db, 'save_plan_answers', { trip: tripId, answers: cleanAnswers(answers) });
        setRev((r) => r + 1);
      },
      setMemberRole: async (tripId, member, role) => {
        await rpc(db, 'set_member_role', { trip: tripId, member, role });
        setTrips((all) =>
          all.map((t) =>
            t.id !== tripId ? t : { ...t, members: t.members.map((m) => (m.userId === member && m.role !== 'owner' ? { ...m, role } : m)) },
          ),
        );
      },
      suggestStop: async (tripId, dayId, stop, insteadOf) => {
        await rpc(db, 'suggest_stop', { trip: tripId, day: dayId, stop, instead_of: insteadOf ?? null });
        setRev((r) => r + 1);
      },
      voteSuggestion: async (_tripId, id, vote) => {
        await rpc(db, 'vote_suggestion', { suggestion: id, vote });
        setRev((r) => r + 1);
      },
      resolveSuggestion: async (tripId, sg, how) => {
        if (how !== 'dismiss') editTrip(tripId, suggestionEdit(sg, how));
        await rpc(db, 'close_suggestion', { suggestion: sg.id, status: how === 'dismiss' ? 'dismissed' : 'added' });
        setRev((r) => r + 1);
      },
      setTripDates: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), userId).setTripDates(...a),
      startVote: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), userId).startVote(...a),
      closeVote: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), userId).closeVote(...a),
      lockPlan: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), userId).lockPlan(...a),
      planInto: (...a) => sharedGroupOps(editTrip, (id) => trips.find((t) => t.id === id), userId).planInto(...a),
      invitePreview: (code) => fetchInvitePreview(db, code),
    };
      return v;
    },
    [loading, syncError, notice, userId, me, profiles, enqueue, db, allTrips, stats, editTrip, insertTrip, load, rev, trips],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function sumCounts(a: Record<string, number>, b: Record<string, number>) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v;
  return out;
}

const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();

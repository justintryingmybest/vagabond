/**
 * Follows, "Want to go" saves, the feed of trips from people you follow, and
 * public traveler profiles.
 *
 * Like the trip store, two backends behind one interface:
 * - Visitors (not signed in): follows and saves are kept on the device and
 *   move into their account the first time they sign in on it.
 * - Signed in: kept in Supabase (migration 0010). Only you can read who you
 *   follow and what you saved; others see just your follower count.
 *
 * The app's built-in example travelers (ids like 'u-justin') aren't accounts,
 * but can be followed the same way.
 */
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

import {
  feedFrom,
  HANDLE,
  isAccountId,
  isTravelerId,
  isTripId,
  loadList,
  saveList,
  takeList,
  toggleId,
  VISITOR_FOLLOWS_KEY,
  VISITOR_SAVES_KEY,
} from '@/lib/social';
import { supabase } from '@/lib/supabase';
import * as ops from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

import { useAuth } from './auth';
import { users as seedUsers } from './seed';
import { useTrips } from './trip-store';

export type Author = { name: string; handle: string };
export type AuthoredTrip = { trip: Trip; author?: Author };
export type Person = { id: string; name: string; handle?: string };

type Social = {
  /** Ids of the travelers you follow, most recent first. */
  following: string[];
  isFollowing: (travelerId: string) => boolean;
  toggleFollow: (travelerId: string) => void;
  /** Ids of trips saved for later ("Want to go"), most recent first. */
  saved: string[];
  isSaved: (tripId: string) => boolean;
  toggleSave: (tripId: string) => void;
  /** Saved trips that aren't in the trip store, loaded from the account. */
  savedRemote: Record<string, AuthoredTrip>;
  /** New trips from people you follow, newest first. */
  feed: AuthoredTrip[];
  /** The people you follow, with names where they can be seen. */
  followingPeople: Person[];
  /** Last follow or save problem, shown where it happened. */
  error: string | null;
  clearError: () => void;
};

const Ctx = createContext<Social | null>(null);

export function useSocial(): Social {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSocial must be used inside SocialProvider');
  return v;
}

export function SocialProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const store = useTrips();
  const userId = auth.session?.user.id;
  if (supabase && userId && store.cloud) {
    return (
      <CloudSocial key={userId} userId={userId}>
        {children}
      </CloudSocial>
    );
  }
  return <DeviceSocial>{children}</DeviceSocial>;
}

const byPublished = (a: AuthoredTrip, b: AuthoredTrip) =>
  (b.trip.publishedAt ?? '').localeCompare(a.trip.publishedAt ?? '');

function usePeople(following: string[], known: Map<string, Author>): Person[] {
  const { users } = useTrips();
  return useMemo(
    () =>
      following.map((id) => {
        const u = users.find((x) => x.id === id) ?? seedUsers.find((x) => x.id === id);
        const k = known.get(id);
        return { id, name: u?.name ?? k?.name ?? 'A traveler', handle: u?.handle ?? k?.handle };
      }),
    [following, users, known],
  );
}

// On the device ----------------------------------------------------------------------

function DeviceSocial({ children }: { children: ReactNode }) {
  const store = useTrips();
  const [following, setFollowing] = useState(() => loadList(VISITOR_FOLLOWS_KEY, isTravelerId));
  const [saved, setSaved] = useState(() => loadList(VISITOR_SAVES_KEY, isTripId));
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return; // nothing changed yet; don't put back what a signing-in tab just took
    }
    saveList(VISITOR_FOLLOWS_KEY, following);
    saveList(VISITOR_SAVES_KEY, saved);
  }, [following, saved]);

  const feed = useMemo(() => feedFrom(store.trips, following).map((trip) => ({ trip })), [store.trips, following]);
  const followingPeople = usePeople(following, useMemo(() => new Map(), []));

  const value = useMemo<Social>(
    () => ({
      following,
      isFollowing: (id) => following.includes(id),
      toggleFollow: (id) => {
        if (!isTravelerId(id) || id === store.currentUserId) return;
        setFollowing((f) => toggleId(f, id));
      },
      saved,
      isSaved: (id) => saved.includes(id),
      toggleSave: (id) => {
        if (isTripId(id)) setSaved((s) => toggleId(s, id));
      },
      savedRemote: {},
      feed,
      followingPeople,
      error,
      clearError: () => setError(null),
    }),
    [following, saved, feed, followingPeople, error, store.currentUserId],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// In the account ----------------------------------------------------------------------

type RemoteRow = { trip: ops.TripRow; author: Author };

function CloudSocial({ userId, children }: { userId: string; children: ReactNode }) {
  const db = supabase!;
  const store = useTrips();
  const [following, setFollowing] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [savedRemote, setSavedRemote] = useState<Record<string, AuthoredTrip>>({});
  const [remoteFeed, setRemoteFeed] = useState<AuthoredTrip[]>([]);
  const [names, setNames] = useState<Map<string, Author>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const toAuthored = (rows: RemoteRow[] | null): AuthoredTrip[] =>
    (rows ?? []).filter((r) => r?.trip).map((r) => ({ trip: ops.fromRow(r.trip), author: r.author }));

  const load = useCallback(async () => {
    const [f, s, mine, feedRes] = await Promise.all([
      db.from('follows').select('followee').order('created_at', { ascending: false }).limit(2000),
      db.from('saved_trips').select('trip_id').order('created_at', { ascending: false }).limit(1000),
      db.rpc('my_saved_trips'),
      db.rpc('following_feed'),
    ]);
    if (f.error || s.error) {
      setError('Couldn’t load who you follow and your saved trips.');
      return;
    }
    const ids = (f.data as { followee: string }[]).map((r) => r.followee).filter(isTravelerId);
    setFollowing(ids);
    setSaved((s.data as { trip_id: string }[]).map((r) => r.trip_id).filter(isTripId));
    if (!mine.error) {
      setSavedRemote(Object.fromEntries(toAuthored(mine.data as RemoteRow[]).map((a) => [a.trip.id, a])));
    }
    if (!feedRes.error) setRemoteFeed(toAuthored(feedRes.data as RemoteRow[]));
    const accounts = ids.filter(isAccountId);
    if (accounts.length) {
      const p = await db.from('profiles').select('id, handle, name').in('id', accounts.slice(0, 500));
      if (!p.error) {
        setNames(new Map((p.data as { id: string; handle: string; name: string }[]).map((r) => [r.id, { name: r.name, handle: r.handle }])));
      }
    }
  }, [db]);

  // Move what the visitor followed and saved on this device into the account, then load.
  useEffect(() => {
    (async () => {
      const follows = takeList(VISITOR_FOLLOWS_KEY, isTravelerId);
      const saves = takeList(VISITOR_SAVES_KEY, isTripId);
      // Oldest first, so the newest ends up on top.
      for (const id of [...follows].reverse()) {
        if (id !== userId) await db.rpc('follow_traveler', { who: id });
      }
      for (const id of [...saves].reverse()) await db.rpc('save_for_later', { t: id });
      await load();
    })();
  }, [db, load, userId]);

  const toggle = useCallback(
    async (
      list: string[],
      setList: (fn: (l: string[]) => string[]) => void,
      id: string,
      add: () => PromiseLike<{ error: { message: string } | null }>,
      remove: () => PromiseLike<{ error: { message: string } | null }>,
    ) => {
      const on = list.includes(id);
      setList((l) => toggleId(l, id));
      const { error: e } = await (on ? remove() : add());
      if (e) {
        setList((l) => (on ? [id, ...l.filter((x) => x !== id)] : l.filter((x) => x !== id)));
        setError(e.message);
        return false;
      }
      return true;
    },
    [],
  );

  // Example travelers' trips are built in, so their part of the feed comes from the store.
  const feed = useMemo(() => {
    const local = feedFrom(store.trips, following.filter((id) => !isAccountId(id))).map((trip) => ({ trip }));
    const seen = new Set(local.map((a) => a.trip.id));
    return [...local, ...remoteFeed.filter((a) => !seen.has(a.trip.id) && following.includes(a.trip.authorId))]
      .sort(byPublished)
      .slice(0, 30);
  }, [store.trips, following, remoteFeed]);
  const followingPeople = usePeople(following, names);

  const value = useMemo<Social>(
    () => ({
      following,
      isFollowing: (id) => following.includes(id),
      toggleFollow: (id) => {
        if (!isTravelerId(id) || id === userId) return;
        toggle(
          following,
          setFollowing,
          id,
          () => db.rpc('follow_traveler', { who: id }),
          () => db.from('follows').delete().eq('follower_id', userId).eq('followee', id),
        ).then((ok) => {
          if (ok && !following.includes(id)) db.rpc('following_feed').then((r) => !r.error && setRemoteFeed(toAuthored(r.data as RemoteRow[])));
        });
      },
      saved,
      isSaved: (id) => saved.includes(id),
      toggleSave: (id) => {
        if (!isTripId(id)) return;
        toggle(
          saved,
          setSaved,
          id,
          () => db.rpc('save_for_later', { t: id }),
          () => db.from('saved_trips').delete().eq('user_id', userId).eq('trip_id', id),
        ).then((ok) => {
          if (ok && !saved.includes(id) && isAccountId(id) && !store.getTrip(id)) {
            db.rpc('my_saved_trips').then((r) => {
              if (!r.error) setSavedRemote(Object.fromEntries(toAuthored(r.data as RemoteRow[]).map((a) => [a.trip.id, a])));
            });
          }
        });
      },
      savedRemote,
      feed,
      followingPeople,
      error,
      clearError: () => setError(null),
    }),
    [following, saved, savedRemote, feed, followingPeople, error, toggle, db, userId, store],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Public profiles ------------------------------------------------------------------------

export type TravelerProfile =
  | { state: 'loading' }
  | { state: 'missing' }
  | {
      state: 'ready';
      id: string;
      name: string;
      handle: string;
      bio: string;
      trips: Trip[];
      /** Unknown for the built-in example travelers. */
      followers?: number;
      forks: number;
      /** One of the app's built-in example travelers, not an account. */
      example: boolean;
    };

type ProfileRes = {
  id: string;
  name: string;
  handle: string;
  bio?: string;
  followers?: number;
  forks?: number;
  trips?: ops.TripRow[];
};

/** A traveler's public profile by username: built-in travelers from the app, accounts from public_profile(). */
export function useTravelerProfile(handle: string | undefined): TravelerProfile {
  const store = useTrips();
  const social = useSocial();
  const isMe = !!handle && handle === store.me.handle && store.cloud;
  // Built-in example travelers come first, except your own username once you're signed in.
  const local =
    handle && !isMe
      ? [...store.users, ...seedUsers].find((u) => u.handle === handle && !isAccountId(u.id) && (u.id !== 'u-me' || !store.cloud))
      : undefined;
  // The loaded profile, for the username it was loaded for, and whether you followed them at that moment
  // (so the follower count moves with your taps).
  const [loaded, setLoaded] = useState<{ handle: string; profile: TravelerProfile; followedAtLoad: boolean } | null>(null);
  const followingRef = useRef(social.following);
  useEffect(() => {
    followingRef.current = social.following;
  }, [social.following]);
  const canLoad = !!handle && !local && !!supabase && HANDLE.test(handle);

  useEffect(() => {
    if (!canLoad || !handle) return;
    const db = supabase!;
    let cancelled = false;
    (async () => {
      const { data, error } = await db.rpc('public_profile', { who: handle });
      if (cancelled) return;
      const p = data as ProfileRes | null;
      if (error || !p?.id) return setLoaded({ handle, profile: { state: 'missing' }, followedAtLoad: false });
      setLoaded({
        handle,
        followedAtLoad: followingRef.current.includes(p.id),
        profile: {
          state: 'ready',
          id: p.id,
          name: p.name,
          handle: p.handle,
          bio: p.bio ?? '',
          trips: (p.trips ?? []).map(ops.fromRow),
          followers: p.followers ?? 0,
          forks: p.forks ?? 0,
          example: false,
        },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [handle, canLoad, isMe]);

  if (local) {
    const trips = store.trips
      .filter((t) => t.authorId === local.id && t.visibility === 'public' && t.publishedAt)
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    return {
      state: 'ready',
      id: local.id,
      name: local.id === store.currentUserId ? 'You' : local.name,
      handle: local.handle,
      bio: local.bio ?? '',
      trips,
      forks: trips.reduce((n, t) => n + (store.forkCounts[t.id] ?? 0), 0),
      example: true,
    };
  }
  if (!canLoad) return { state: 'missing' };
  if (!loaded || loaded.handle !== handle) return { state: 'loading' };
  const remote = loaded.profile;
  if (remote.state !== 'ready') return remote;
  const shift = Number(social.isFollowing(remote.id)) - Number(loaded.followedAtLoad);
  const mine = isMe ? { name: store.me.name, bio: store.me.bio ?? remote.bio } : {};
  return { ...remote, ...mine, followers: Math.max(0, (remote.followers ?? 0) + shift) };
}

/** Where "by <name>" on a trip leads: the author's profile, if they have a username. */
export function useAuthorHandle(trip: Trip, author?: Author): string | undefined {
  const { users } = useTrips();
  return author?.handle ?? [...users, ...seedUsers].find((u) => u.id === trip.authorId)?.handle;
}

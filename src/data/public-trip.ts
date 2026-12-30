/**
 * Loads a published trip for its public page, tripfork.app/t/<slug>.
 * Works signed out: trips the app already has come from the store; others
 * come from Supabase's public_trip(), one trip at a time.
 */
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';
import * as ops from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

import { findTrip, useTrips } from './trip-store';

type Author = { name: string; handle: string };
export type PublicTrip =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'ready'; trip: Trip; author: Author; forks: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,80}$/;

export function usePublicTrip(key: string | undefined): PublicTrip {
  const store = useTrips();
  const local = key ? findTrip(store.trips, key) : undefined;
  const localReady = local && local.visibility === 'public';
  const [remote, setRemote] = useState<PublicTrip>({ state: 'loading' });

  useEffect(() => {
    if (localReady || !key) return;
    const db = supabase;
    if (!db || !(UUID.test(key) || SLUG.test(key))) {
      setRemote({ state: 'missing' });
      return;
    }
    let cancelled = false;
    (async () => {
      // One trip by its link. Signed-out visitors can't list trips or
      // profiles; public_trip() returns just this trip, its author and forks.
      const { data, error } = await db.rpc('public_trip', { key });
      if (cancelled) return;
      const res = data as { trip: ops.TripRow; author: Author; forks: number } | null;
      if (error || !res?.trip) return setRemote({ state: 'missing' });
      const trip = ops.fromRow(res.trip);
      setRemote({ state: 'ready', trip, author: res.author, forks: res.forks ?? 0 });
    })();
    return () => {
      cancelled = true;
    };
  }, [key, localReady]);

  if (local && localReady) {
    const u = store.users.find((x) => x.id === local.authorId);
    return {
      state: 'ready',
      trip: local,
      author: { name: u?.name ?? store.userName(local.authorId), handle: u?.handle ?? 'traveler' },
      forks: store.forkCounts[local.id] ?? 0,
    };
  }
  if (store.loading && !local) return { state: 'loading' };
  return remote;
}

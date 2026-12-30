/**
 * Loads a published trip for its public page, tripfork.app/t/<slug>.
 * Works signed out: trips the app already has come from the store; others
 * are read straight from Supabase, where published trips are public.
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
      const q = db
        .from('trips')
        .select('id, author_id, visibility, published_at, slug, forked_from_id, doc, version')
        .eq('visibility', 'public');
      const { data, error } = await (UUID.test(key) ? q.eq('id', key) : q.eq('slug', key)).maybeSingle();
      if (cancelled) return;
      if (error || !data) return setRemote({ state: 'missing' });
      const trip = ops.fromRow(data as unknown as ops.TripRow);
      const [prof, stats] = await Promise.all([
        db.from('profiles').select('name, handle').eq('id', trip.authorId).maybeSingle(),
        db.rpc('fork_stats'),
      ]);
      if (cancelled) return;
      const author = (prof.data as Author | null) ?? { name: 'A traveler', handle: 'traveler' };
      const row = (stats.data as { trip_id: string; total: number }[] | null)?.find((r) => r.trip_id === trip.id);
      setRemote({ state: 'ready', trip, author, forks: row?.total ?? 0 });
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

/**
 * The group plan for a trip, fetched again whenever friends' changes arrive.
 * Plus small device-only memory: what the trip looked like when you last
 * opened it ("3 changes since you last looked"), and answers typed on an
 * invite page before signing up.
 */
import { useCallback, useEffect, useState } from 'react';

import { cleanAnswers, emptyPlan, type GroupPlan, type PlanAnswers, type Snapshot } from '@/lib/group';
import type { Trip } from '@/lib/types';

import { useTrips } from './trip-store';

export function useGroupPlan(trip: Trip | undefined, enabled = true) {
  const store = useTrips();
  const [plan, setPlan] = useState<GroupPlan>(emptyPlan);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const isMember = !!trip?.members.some((m) => m.userId === store.currentUserId);
  const id = trip?.id;
  const on = enabled && isMember && !!id;
  const { groupPlan, rev } = store;

  const reload = useCallback(() => {
    if (!on || !id) return;
    groupPlan(id)
      .then((p) => {
        setPlan(p);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoaded(true));
  }, [on, id, groupPlan]);

  useEffect(() => {
    // Fetch after the effect runs, not inside it, so its state updates don't cascade.
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload, rev]);

  return { plan, error, loaded, reload };
}

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const kv = () => (globalThis as { localStorage?: KV }).localStorage;

function read<T>(key: string): T | undefined {
  try {
    const raw = kv()?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === undefined) kv()?.removeItem(key);
    else kv()?.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: nothing to remember then.
  }
}

/** What a trip looked like the last time this person opened it, on this device. */
export const loadSnapshot = (userId: string, tripId: string) => read<Snapshot>(`tf-seen-${userId}-${tripId}`);
export const saveSnapshot = (userId: string, tripId: string, s: Snapshot) => write(`tf-seen-${userId}-${tripId}`, s);

/** Answers typed on an invite page before signing up, kept until the person joins. */
export const loadPendingAnswers = (code: string) => {
  const a = read<PlanAnswers>(`tf-invite-${code}`);
  return a ? cleanAnswers(a) : undefined;
};
export const savePendingAnswers = (code: string, a: PlanAnswers | undefined) => write(`tf-invite-${code}`, a);

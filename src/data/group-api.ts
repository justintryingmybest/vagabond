/**
 * Planning together, in the cloud: the database functions from migration
 * 0012, and turning what they return into the app's types. Everything that
 * comes back is cleaned again, since other people typed it.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { cleanAnswers, cleanLine, type GroupPerson, type GroupPlan, type PlanAnswers, type SuggestedStop, type Suggestion } from '@/lib/group';
import type { Budget } from '@/lib/budget';
import type { Interest, StopKind } from '@/lib/types';

/** What an invite link shows before joining. */
export type InvitePreview = {
  title: string;
  destination: string;
  coverEmoji: string;
  /** Set once the group has picked days. */
  startDate?: string;
  roughMonth?: string;
  organizer: string;
  people: string[];
};

/** The database hasn't had migration 0012 yet. */
export const NOT_ON_YET = 'Planning together isn’t on yet. Ask the TripFork team to apply the latest database update.';

const missing = (e: { message?: string; code?: string } | null) =>
  !!e && (e.code === 'PGRST202' || /could not find the function|does not exist/i.test(e.message ?? ''));

function fail(e: { message?: string; code?: string }): never {
  throw new Error(missing(e) ? NOT_ON_YET : (e.message ?? 'Something went wrong'));
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function toPerson(r: Raw): GroupPerson {
  const a = cleanAnswers({
    freeDays: ids(r.free_days),
    home: str(r.home),
    pace: str(r.pace) as PlanAnswers['pace'],
    interests: ids(r.interests) as Interest[],
    mustDo: str(r.must_do),
  });
  return {
    userId: String(r.user_id),
    answered: r.answered === true,
    freeDays: a.freeDays,
    interests: a.interests,
    ...(a.home ? { home: a.home } : {}),
    ...(a.pace ? { pace: a.pace } : {}),
    ...(a.mustDo ? { mustDo: a.mustDo } : {}),
  };
}

function toStop(r: Raw): SuggestedStop {
  const loc = (r.location ?? {}) as Raw;
  const kind = str(r.kind);
  return {
    title: cleanLine(r.title, 80) || 'Suggested stop',
    kind: (kind === 'food' || kind === 'excursion' ? kind : 'place') as StopKind,
    location: { lat: Number(loc.lat) || 0, lng: Number(loc.lng) || 0 },
    tags: cleanAnswers({ interests: ids(r.tags) as Interest[] }).interests,
    ...(str(r.startTime) && /^\d{2}:\d{2}$/.test(String(r.startTime)) ? { startTime: String(r.startTime) } : {}),
    ...(str(r.placeId) ? { placeId: String(r.placeId) } : {}),
  };
}

function toSuggestion(r: Raw): Suggestion {
  const status = str(r.status);
  return {
    id: String(r.id),
    byId: String(r.by_id),
    dayId: String(r.day_id),
    stop: toStop((r.stop ?? {}) as Raw),
    ...(str(r.instead_of) ? { insteadOf: String(r.instead_of) } : {}),
    up: ids(r.up),
    down: ids(r.down),
    status: status === 'added' || status === 'dismissed' ? status : 'open',
    createdAt: str(r.created_at) ?? '',
  };
}

export async function fetchGroupPlan(db: SupabaseClient, tripId: string): Promise<GroupPlan> {
  const { data, error } = await db.rpc('group_plan', { trip: tripId });
  if (error) fail(error);
  const r = (data ?? {}) as Raw;
  const mine = r.mine as Raw | null | undefined;
  const budget = Number(r.budget);
  return {
    people: (Array.isArray(r.people) ? (r.people as Raw[]) : []).map(toPerson),
    avoid: ids(r.avoid).map((t) => cleanLine(t, 120)).filter(Boolean),
    ...(budget === 1 || budget === 2 || budget === 3 ? { budget: budget as Budget } : {}),
    budgetCount: Number(r.budget_count) || 0,
    ...(mine
      ? {
          mine: cleanAnswers({
            freeDays: ids(mine.free_days),
            home: str(mine.home),
            pace: str(mine.pace) as PlanAnswers['pace'],
            interests: ids(mine.interests) as Interest[],
            mustDo: str(mine.must_do),
            avoid: str(mine.avoid),
            budget: Number(mine.budget) as Budget,
          }),
        }
      : {}),
    suggestions: (Array.isArray(r.suggestions) ? (r.suggestions as Raw[]) : []).map(toSuggestion),
  };
}

export async function fetchInvitePreview(db: SupabaseClient, code: string): Promise<InvitePreview | null> {
  const { data, error } = await db.rpc('invite_preview', { code });
  if (error) fail(error);
  if (!data) return null;
  const r = data as Raw;
  return {
    title: cleanLine(r.title, 80) || 'A trip',
    destination: cleanLine(r.destination, 80),
    coverEmoji: cleanLine(r.cover_emoji, 8) || '🗺️',
    ...(str(r.start_date) ? { startDate: String(r.start_date) } : {}),
    ...(str(r.rough_month) ? { roughMonth: String(r.rough_month).slice(0, 7) } : {}),
    organizer: cleanLine(r.organizer, 30) || 'A friend',
    people: ids(r.people).map((n) => cleanLine(n, 30)).filter(Boolean).slice(0, 12),
  };
}

export async function rpc(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(fn, args);
  if (error) fail(error);
  return data;
}

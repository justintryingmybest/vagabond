/**
 * Drafts: every trip starts as a draft that only its travelers can see, and
 * stays one until its author publishes it. These helpers decide what the
 * Trips tab and the trip page say about a draft: how long ago it changed,
 * which one to pick up next, and what's left before it's worth publishing.
 */
import type { Trip } from './types.ts';

export const isDraft = (t: Pick<Trip, 'publishedAt'>) => !t.publishedAt;

/** "just now", "5 min ago", "3 hr ago", "yesterday", "4 days ago", or a date. */
export function editedAgo(iso: string | undefined, now = new Date()): string | undefined {
  if (!iso) return undefined;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return undefined;
  const min = Math.round((now.getTime() - then.getTime()) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const days = Math.round(hr / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return then.toISOString().slice(0, 10);
}

/** Drafts, most recently edited first. Ones never edited on this device keep their order at the end. */
export function sortDrafts<T extends Pick<Trip, 'publishedAt' | 'editedAt'>>(trips: T[]): T[] {
  return trips
    .filter(isDraft)
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (b.t.editedAt ?? '').localeCompare(a.t.editedAt ?? '') || a.i - b.i)
    .map(({ t }) => t);
}

export type ReadyItem = {
  key: 'stops' | 'over' | 'note' | 'ratings';
  label: string;
  done: boolean;
  /** Shown when not done. */
  hint: string;
  /** Publishing waits for these; the rest are suggestions. */
  required: boolean;
};

/** What's left before a draft is worth publishing. */
export function readiness(trip: Trip, today = new Date().toISOString().slice(0, 10)): ReadyItem[] {
  const stops = trip.days.flatMap((d) => d.stops).filter((s) => !s.homeTravel);
  const emptyDays = trip.days.filter((d) => !d.stops.some((s) => !s.homeTravel)).length;
  const rated = stops.filter((s) => s.review && (s.review.stars || s.review.verdict || s.review.note)).length;
  const rateable = stops.filter((s) => s.kind !== 'flight' && s.kind !== 'transit').length;
  return [
    {
      key: 'stops',
      label: 'Every day has a plan',
      done: trip.days.length > 0 && emptyDays === 0,
      hint:
        trip.days.length === 0
          ? 'Add at least one day.'
          : `${emptyDays} ${emptyDays === 1 ? 'day has' : 'days have'} no stops yet.`,
      required: true,
    },
    {
      key: 'over',
      label: 'The trip has happened',
      done: !!trip.endDate && trip.endDate < today,
      hint: 'Most people publish after they’re home, so the recap shows what really happened.',
      required: false,
    },
    {
      key: 'note',
      label: 'A note about the trip',
      done: !!trip.blurb?.trim(),
      hint: 'A line or two helps people decide if it’s for them.',
      required: false,
    },
    {
      key: 'ratings',
      label: 'Stops rated',
      done: rateable === 0 || rated >= Math.min(3, rateable),
      hint: 'Rate a few stops (must do or skippable) so a fork can be made shorter.',
      required: false,
    },
  ];
}

export const canPublish = (items: ReadyItem[]) => items.every((i) => i.done || !i.required);

/** What a published trip goes back to when its author moves it back to drafts. */
export function unpublished(t: Trip): Trip {
  return { ...t, visibility: 'private', publishedAt: undefined };
}

/**
 * Trips built around a fixed event (a wedding, a concert, a conference).
 * The event's stops are locked: weather swaps and suggestions plan around
 * them, and forking moves the trip so the event lands on the new date.
 * Pure functions, shared by the Plan, trip and fork screens.
 */
import { addDays } from './dates.ts';
import { findAirport } from './flights.ts';
import { distanceKm } from './geo.ts';
import type { AnchorKind, Day, LatLng, Stop, Trip, TripAnchor } from './types.ts';

export const ANCHOR_KINDS: { kind: AnchorKind; label: string; emoji: string }[] = [
  { kind: 'wedding', label: 'Wedding', emoji: '💍' },
  { kind: 'celebration', label: 'Celebration', emoji: '🎉' },
  { kind: 'concert', label: 'Concert', emoji: '🎤' },
  { kind: 'sports', label: 'Game or race', emoji: '🏟️' },
  { kind: 'conference', label: 'Conference', emoji: '🗂️' },
  { kind: 'other', label: 'Event', emoji: '📍' },
];

export const anchorLabel = (kind: AnchorKind) => ANCHOR_KINDS.find((k) => k.kind === kind)?.label ?? 'Event';
export const anchorEmoji = (kind: AnchorKind) => ANCHOR_KINDS.find((k) => k.kind === kind)?.emoji ?? '📍';

/** True for stops that are part of the trip's fixed event. */
export const isAnchored = (s: Stop) => !!s.anchorId;

/** A day holding part of the fixed event can't be swapped or moved. */
export const isLockedDay = (d: Day) => d.stops.some(isAnchored);

/** The day the main event happens on, if it's in the trip. */
export function anchorDay(t: Trip): Day | undefined {
  if (!t.anchor) return undefined;
  return t.days.find((d) => d.date === t.anchor!.date && d.stops.some((s) => s.anchorId === t.anchor!.id));
}

/** The locked stop for an event, placed on its day. */
export function anchorStop(a: TripAnchor): Stop {
  return {
    id: `s-anchor-${a.id}`,
    title: a.title,
    kind: 'place',
    location: a.location,
    ...(a.startTime ? { startTime: a.startTime } : {}),
    ...(a.notes || a.venue ? { notes: [a.venue, a.notes].filter(Boolean).join('. ') } : {}),
    tags: [],
    booking: { status: 'not_needed' },
    skippedBy: [],
    anchorId: a.id,
  };
}

/** Dates for a trip grown around an event: `before` days ahead of it and `after` days following. */
export function datesAround(eventDate: string, before: number, after: number) {
  const startDate = addDays(eventDate, -before);
  const dayCount = before + 1 + after;
  return { startDate, dayCount, anchorIndex: before, endDate: addDays(eventDate, after) };
}

/** Put the event's stop on its day, in time order, ahead of untimed stops. */
export function placeAnchor(days: Day[], a: TripAnchor): Day[] {
  const stop = anchorStop(a);
  return days.map((d) => {
    if (d.date !== a.date) return d;
    const rest = d.stops.filter((s) => s.anchorId !== a.id);
    return { ...d, title: d.title ?? a.title, stops: byTime([...rest, stop]) };
  });
}

const mins = (t?: string) => {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return undefined;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Timed stops in time order; untimed ones keep their place after them. */
function byTime(stops: Stop[]): Stop[] {
  const timed = stops.filter((s) => mins(s.startTime) !== undefined).sort((a, b) => mins(a.startTime)! - mins(b.startTime)!);
  const untimed = stops.filter((s) => mins(s.startTime) === undefined);
  return [...timed, ...untimed];
}

export type AnchorWarning = { kind: 'outside' | 'overlap' | 'late' | 'tight'; message: string; stopId?: string };

/** Hours an event is assumed to last when it has no end time. */
const DEFAULT_HOURS = 4;
/** Arrive at least this long before the event starts. */
const BUFFER_MIN = 60;
/** Rough door-to-door speed for getting from the airport to the event. */
const GROUND_KMH = 60;

/**
 * Things that clash with the fixed event: it falls outside the trip's dates,
 * another stop overlaps it, or the traveler's flight lands too late to make it.
 */
export function anchorWarnings(t: Trip, me?: string): AnchorWarning[] {
  const a = t.anchor;
  if (!a) return [];
  const out: AnchorWarning[] = [];
  const label = anchorLabel(a.kind).toLowerCase();
  if (a.date < t.startDate || a.date > t.endDate) {
    out.push({ kind: 'outside', message: `The ${label} on ${a.date} is outside this trip’s dates.` });
    return out;
  }
  const start = mins(a.startTime);
  const end = mins(a.endTime) ?? (start !== undefined ? start + DEFAULT_HOURS * 60 : undefined);
  const day = t.days.find((d) => d.date === a.date);
  const going = (s: Stop) => !me || !s.skippedBy.includes(me);

  if (day && start !== undefined && end !== undefined) {
    for (const s of day.stops) {
      const m = mins(s.startTime);
      if (s.anchorId || m === undefined || !going(s) || s.kind === 'lodging') continue;
      if (m >= start && m < end) {
        out.push({ kind: 'overlap', stopId: s.id, message: `“${s.title}” at ${s.startTime} overlaps the ${label}.` });
      }
    }
  }

  // The last flight that lands on or before the event day decides whether you make it.
  const landings = t.days
    .flatMap((d) => d.stops.filter((s) => s.kind === 'flight' && going(s)).map((s) => ({ s, ...landing(s, d.date) })))
    .filter((x) => x.date <= a.date);
  const last = landings[landings.length - 1];
  if (last && last.date === a.date && start !== undefined) {
    const lands = mins(last.time);
    if (lands !== undefined) {
      const ground = Math.round((distanceKm(last.at, a.location) / GROUND_KMH) * 60);
      const ready = lands + ground + BUFFER_MIN;
      if (lands >= start) {
        out.push({ kind: 'late', stopId: last.s.id, message: `Your flight gets in at ${fmt(lands)}, after the ${label} starts at ${a.startTime}.` });
      } else if (ready > start) {
        out.push({
          kind: 'tight',
          stopId: last.s.id,
          message: `Your flight gets in at ${fmt(lands)} and it’s about ${hours(ground)} to the ${label}, which starts at ${a.startTime}. That’s tight.`,
        });
      }
    }
  }
  return out;
}

/**
 * When and where a flight lands. A flight stop's startTime is its departure;
 * flights the traveler types in also carry `flight.arriveTime` (and
 * `arrivesNextDay`), which win. Without them, startTime stands in. The
 * arrival airport is used for the drive to the event when we know it.
 */
function landing(s: Stop, dayDate: string): { date: string; time?: string; at: LatLng } {
  const f = s.flight;
  const at = (f?.to && findAirport(f.to)?.location) || s.location;
  if (f?.arriveTime) return { date: f.arrivesNextDay ? addDays(dayDate, 1) : dayDate, time: f.arriveTime, at };
  return { date: dayDate, time: s.startTime, at };
}

const fmt = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hours = (m: number) => (m < 90 ? `${Math.max(5, Math.round(m / 5) * 5)} minutes` : `${Math.round(m / 30) / 2} hours`);

/** "Sun, Aug 30" for an ISO date. */
export function eventDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** One line for a pill or card: "Wedding · Sun, Aug 30 · 11:00". */
export function anchorSummary(a: TripAnchor): string {
  return [anchorLabel(a.kind), eventDate(a.date), a.startTime].filter(Boolean).join(' · ');
}

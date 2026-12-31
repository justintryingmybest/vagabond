/**
 * What goes on a trip's single map: each day's stops in that day's color.
 * Pure, so web and iOS draw the same thing.
 */
import { asItHappened } from './outcome.ts';
import type { Stop, Trip } from './types.ts';

/** One color per day, repeating after eight. Picked to read on the map and next to each other. */
export const DAY_COLORS = ['#F04E2A', '#0A66FF', '#1F9D55', '#7C4DFF', '#C27803', '#E0457B', '#0E8F9B', '#5B6472'];

export const dayColor = (i: number) => DAY_COLORS[i % DAY_COLORS.length];

export type MapDay = {
  dayId: string;
  /** 0-based day number. */
  index: number;
  color: string;
  /** Stops to pin, with `n` matching the stop's number in the day's list. */
  stops: { stop: Stop; n: number }[];
};

/**
 * Days with the stops to pin. Flights are left out, since the airport at home would
 * pull the map across the world, unless the trip has nothing else to show.
 */
export function mapDays(trip: Trip): MapDay[] {
  const onlyFlights = trip.days.every((d) => d.stops.every((s) => s.kind === 'flight'));
  return trip.days.map((d, index) => ({
    dayId: d.id,
    index,
    color: dayColor(index),
    // Swapped stops are pinned where the travelers really went (src/lib/outcome.ts).
    stops: d.stops.map((stop, i) => ({ stop: asItHappened(stop), n: i + 1 })).filter((s) => onlyFlights || s.stop.kind !== 'flight'),
  }));
}

/** The day a stop is on, if any. */
export const dayOfStop = (trip: Trip, stopId: string) =>
  trip.days.find((d) => d.stops.some((s) => s.id === stopId))?.id;

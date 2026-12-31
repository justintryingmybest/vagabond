/**
 * Getting there and back: the traveler's "Leaving from" and "Returning to"
 * airports turn into a flight on the first day and one on the last day.
 *
 * Where someone lives is personal, so these stops are marked `homeTravel`
 * and never go into a published trip (see publicDoc() in trip-ops.ts and
 * migration 0008). Members of the trip still see them.
 */
import { type Airport, airportKm, nearestAirport } from './flights.ts';
import type { Day, LatLng, Stop } from './types.ts';

/** Closer than this, people usually drive or take the train, so no flight is added. */
export const DRIVE_KM = 150;

export type HomeTrip = { from: Airport; to: Airport };

const name = (a: Airport) => `${a.city} (${a.code})`;

function homeFlight(from: Airport, to: Airport, at: LatLng, id: string, note: string): Stop {
  return {
    id,
    title: `Fly ${name(from)} to ${name(to)}`,
    kind: 'flight',
    location: at,
    notes: note,
    tags: [],
    booking: { status: 'to_book' },
    skippedBy: [],
    flight: { from: from.code, to: to.code },
    homeTravel: true,
  };
}

/** Other stops kept on a travel day, so it isn't overpacked. */
const TRAVEL_DAY_STOPS = 2;

function lighten(stops: Stop[]): Stop[] {
  let others = 0;
  return stops.filter((s) => !!s.anchorId || s.kind === 'flight' || ++others <= TRAVEL_DAY_STOPS);
}

/**
 * Add the flight out on the first day and the flight home on the last day.
 * `arriveNear` and `leaveNear` are the centers of the first and last part of
 * the trip; each flight uses the closest airport to them. A flight is left
 * out when home is within driving distance.
 */
export function addHomeTravel(days: Day[], home: HomeTrip, arriveNear: LatLng, leaveNear: LatLng): Day[] {
  if (days.length === 0) return days;
  const inbound = nearestAirport(arriveNear);
  const outbound = nearestAirport(leaveNear);
  const flyIn = airportKm(home.from.location, arriveNear) > DRIVE_KM && inbound.code !== home.from.code;
  const flyOut = airportKm(home.to.location, leaveNear) > DRIVE_KM && outbound.code !== home.to.code;
  const out = days.map((d) => ({ ...d, stops: d.stops.filter((s) => !s.homeTravel) }));
  const first = out[0];
  const last = out[out.length - 1];
  if (flyIn) {
    first.stops = [
      homeFlight(home.from, inbound, inbound.location, `s-home-out-${first.id}`, 'Getting there. Only people on this trip see it.'),
      ...lighten(first.stops),
    ];
  }
  if (flyOut) {
    last.stops = [
      ...lighten(last.stops),
      homeFlight(outbound, home.to, outbound.location, `s-home-back-${last.id}`, 'Heading home. Only people on this trip see it.'),
    ];
  }
  return out;
}

/** A short line for a proposal, e.g. "✈️ JFK → LIS on day 1, FAO → JFK on day 7". */
export function homeTravelSummary(days: Day[]): string | undefined {
  const parts: string[] = [];
  days.forEach((d, i) =>
    d.stops
      .filter((s) => s.homeTravel && s.flight)
      .forEach((s) => parts.push(`${s.flight!.from} → ${s.flight!.to} on day ${i + 1}`)),
  );
  return parts.length ? `✈️ ${parts.join(', ')}` : undefined;
}

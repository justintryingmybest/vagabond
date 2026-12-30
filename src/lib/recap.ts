/**
 * Numbers and map shapes for a trip's shareable recap (story card, sticker).
 * Pure, so the web image drawing and any later native version share them.
 */
import { distanceKm } from './geo.ts';
import type { LatLng, Stop, Trip } from './types.ts';

/** Stops shown on the route. Flights and hotels would pull the line off the map. */
export const routeStops = (trip: Trip): Stop[] =>
  trip.days.flatMap((d) => d.stops).filter((s) => s.kind !== 'flight' && s.kind !== 'lodging');

export type RecapStats = {
  days: number;
  /** Things done: places, meals and excursions. */
  stops: number;
  km: number;
  /** Booked spend per traveler, when any prices are known. */
  costPerPersonCents?: number;
  currency: string;
};

export function recapStats(trip: Trip): RecapStats {
  const route = routeStops(trip);
  let km = 0;
  for (let i = 1; i < route.length; i++) km += distanceKm(route[i - 1].location, route[i].location);
  const all = trip.days.flatMap((d) => d.stops);
  const booked = all.filter((s) => s.booking.status === 'booked' && s.booking.priceCents);
  const spent =
    booked.reduce((n, s) => n + (s.booking.priceCents ?? 0), 0) +
    trip.expenses.filter((e) => !e.stopId).reduce((n, e) => n + e.amountCents, 0);
  const travelers = Math.max(1, trip.members.length);
  return {
    days: trip.days.length,
    stops: route.filter((s) => s.kind !== 'transit').length,
    km: Math.round(km),
    costPerPersonCents: spent > 0 ? Math.round(spent / travelers) : undefined,
    currency: booked[0]?.booking.currency ?? trip.expenses[0]?.currency ?? 'USD',
  };
}

export type Point = { x: number; y: number };

/**
 * Places points in a w×h box, keeping the map's proportions (longitude is
 * squeezed by latitude) and leaving `pad` on every side.
 */
export function projectRoute(points: LatLng[], w: number, h: number, pad: number): Point[] {
  if (points.length === 0) return [];
  const midLat = points.reduce((n, p) => n + p.lat, 0) / points.length;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xs = points.map((p) => p.lng * k);
  const ys = points.map((p) => -p.lat);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const scale = Math.min((w - 2 * pad) / (spanX || 1), (h - 2 * pad) / (spanY || 1));
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return xs.map((x, i) => ({ x: offX + (x - minX) * scale, y: offY + (ys[i] - minY) * scale }));
}

/** "Oct 4 – 13, 2026" or "Sep 28 – Oct 3, 2026". */
export function dateRange(start: string, end: string): string {
  const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const year = end.slice(0, 4);
  const a = fmt(start, { month: 'short', day: 'numeric' });
  const b = sameMonth ? fmt(end, { day: 'numeric' }) : fmt(end, { month: 'short', day: 'numeric' });
  return start === end ? `${a}, ${year}` : `${a} – ${b}, ${year}`;
}

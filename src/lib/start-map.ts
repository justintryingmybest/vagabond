/**
 * Where the Plan tab's map starts, and the "Where to?" search above it.
 *
 * First visit: a wide view with a pin for each featured trip and each sample
 * city guide. Coming back: the last area they planned (kept on the device).
 * To change the starting pins, edit FEATURED (src/data/featured.ts, `place`)
 * or the sample city list; the wide view fits whatever pins there are.
 */
import { distanceKm } from './geo.ts';
import type { LatLng } from './types.ts';

export type StartPin = {
  id: string;
  kind: 'featured' | 'sample';
  /** Short name on the pin, e.g. "Croatia" or "Lisbon". */
  label: string;
  /** Line under the name in search results and the callout. */
  detail: string;
  location: LatLng;
  /** What the map shows when the pin is picked. */
  view: LatLng[];
  /** For a featured trip, its id so the callout can open it. */
  tripId?: string;
};

/** A place found by "Where to?": a starting pin, or any city with a listed airport. */
export type Destination = { id: string; label: string; detail: string; view: LatLng[]; tripId?: string };

/** How far around a city the map shows when one is picked (km). */
const CITY_RADIUS_KM = 12;
/** Stops of a featured trip this far from its busiest spot are left out of its view (e.g. a side trip abroad). */
const TRIP_REGION_KM = 300;

/** A box about `km` across each way around a point, so the map frames a city rather than a street. */
export function around(c: LatLng, km = CITY_RADIUS_KM): LatLng[] {
  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.2, Math.cos((c.lat * Math.PI) / 180)));
  return [
    { lat: c.lat - dLat, lng: c.lng - dLng },
    { lat: c.lat + dLat, lng: c.lng + dLng },
  ];
}

/** The point with the most others within `km`: where a trip mostly happens. */
export function densest(points: LatLng[], km = 100): LatLng | undefined {
  let best: LatLng | undefined;
  let bestN = -1;
  for (const p of points) {
    const n = points.filter((q) => distanceKm(p, q) <= km).length;
    if (n > bestN) {
      best = p;
      bestN = n;
    }
  }
  return best;
}

export type FeaturedInput = { tripId: string; place: string; title: string; stops: LatLng[] };
export type CityInput = { id: string; name: string; country: string; center: [number, number] };

export function buildStartPins(featured: FeaturedInput[], cities: CityInput[]): StartPin[] {
  const pins: StartPin[] = [];
  for (const f of featured) {
    const hub = densest(f.stops);
    if (!hub) continue;
    const region = f.stops.filter((p) => distanceKm(p, hub) <= TRIP_REGION_KM);
    pins.push({
      id: `featured-${f.tripId}`,
      kind: 'featured',
      label: f.place,
      detail: `Featured trip: ${f.title}`,
      location: hub,
      view: region.length > 1 ? region : around(hub),
      tripId: f.tripId,
    });
  }
  for (const c of cities) {
    const location = { lat: c.center[0], lng: c.center[1] };
    pins.push({
      id: `sample-${c.id}`,
      kind: 'sample',
      label: c.name,
      detail: `${c.country} · sample city guide`,
      location,
      view: around(location),
    });
  }
  return pins;
}

export const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Results for what someone typed: our own pins first (name or trip title),
 * then other cities, without repeating a city a pin already covers.
 */
export function searchDestinations(
  text: string,
  pins: StartPin[],
  cities: { code: string; city: string; location: LatLng }[],
  limit = 5,
): Destination[] {
  const q = fold(text);
  if (q.length < 2) return [];
  const mine = pins
    .filter((p) => fold(p.label).includes(q) || (q.length >= 3 && fold(p.detail).includes(q)))
    .sort((a, b) => Number(fold(b.label).startsWith(q)) - Number(fold(a.label).startsWith(q)));
  const seen = new Set(pins.map((p) => fold(p.label)));
  const others: Destination[] = [];
  for (const a of cities) {
    const key = fold(a.city);
    if (seen.has(key)) continue;
    seen.add(key);
    others.push({ id: `city-${a.code}`, label: a.city, detail: `Near ${a.code} airport`, view: around(a.location) });
  }
  return [...mine.map(({ id, label, detail, view, tripId }) => ({ id, label, detail, view, ...(tripId ? { tripId } : {}) })), ...others].slice(
    0,
    limit,
  );
}

// ---- The last planned area, kept on this device ----

export const LAST_VIEW_KEY = 'tripfork.plan-last-view.v1';

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

const okPoint = (p: unknown): p is LatLng =>
  !!p &&
  typeof (p as LatLng).lat === 'number' &&
  typeof (p as LatLng).lng === 'number' &&
  Math.abs((p as LatLng).lat) <= 90 &&
  Math.abs((p as LatLng).lng) <= 180;

/** Parse a stored view: a short list of points to fit. Anything malformed is ignored. */
export function readLastView(raw: string | null): LatLng[] | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v) || v.length < 1 || v.length > 200 || !v.every(okPoint)) return null;
    return v.map((p) => ({ lat: p.lat, lng: p.lng }));
  } catch {
    return null;
  }
}

export function loadLastView(): LatLng[] | null {
  try {
    return readLastView(storage()?.getItem(LAST_VIEW_KEY) ?? null);
  } catch {
    return null;
  }
}

/** Remember an area they planned, as its bounding corners. */
export function saveLastView(points: LatLng[]): void {
  if (!points.length) return;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const corners = [
    { lat: Math.min(...lats), lng: Math.min(...lngs) },
    { lat: Math.max(...lats), lng: Math.max(...lngs) },
  ];
  try {
    storage()?.setItem(LAST_VIEW_KEY, JSON.stringify(corners));
  } catch {
    // Unavailable: they start from the wide view next time.
  }
}

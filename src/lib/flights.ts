/**
 * The traveler's own flights. When someone forks a trip, the author's flights
 * rarely fit (different home airport, different dates), so the fork screen
 * lets them swap each flight for their own or add one. There's no live flight
 * search yet: people type the airports and times, and can paste a booking link.
 */
import { AIRPORT_ROWS } from '../data/airports.ts';
import { safeUrl } from './safe-url.ts';
import type { Booking, LatLng, Stop, Trip } from './types.ts';

export type Airport = { code: string; city: string; country?: string; location: LatLng };

let airports: Map<string, Airport> | undefined;

function airportMap(): Map<string, Airport> {
  if (!airports) {
    airports = new Map();
    for (const line of AIRPORT_ROWS.split('\n')) {
      const [c, lat, lng, city, country] = line.split('|');
      if (c && city) airports.set(c, { code: c, city, ...(country ? { country } : {}), location: { lat: Number(lat), lng: Number(lng) } });
    }
  }
  return airports;
}

/** Every listed airport. */
export const allAirports = (): Airport[] => [...airportMap().values()];

/** Look up a 3-letter airport code. Returns undefined for codes we don't list. */
export function findAirport(code: string): Airport | undefined {
  return airportMap().get(normalizeCode(code));
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Airports matching what someone typed: an exact code first, then cities
 * starting with the text, then cities containing it. At most `limit`.
 */
export function searchAirports(text: string, limit = 4): Airport[] {
  const q = fold(text);
  if (q.length < 2) return [];
  const all = allAirports();
  const exact = q.length === 3 ? all.filter((a) => a.code.toLowerCase() === q) : [];
  const starts = all.filter((a) => !exact.includes(a) && fold(a.city).startsWith(q));
  const contains = q.length >= 3 ? all.filter((a) => !exact.includes(a) && !starts.includes(a) && fold(a.city).includes(q)) : [];
  return [...exact, ...starts, ...contains].slice(0, limit);
}

/** The listed airport closest to a spot. */
export function nearestAirport(p: LatLng): Airport {
  let best: Airport | undefined;
  let bestKm = Infinity;
  for (const a of airportMap().values()) {
    const d = km(a.location, p);
    if (d < bestKm) {
      best = a;
      bestKm = d;
    }
  }
  return best!;
}

/** Distance in km between two spots (flat-earth approximation, fine under ~1000 km). */
export const airportKm = (a: LatLng, b: LatLng) => km(a, b);

/** "ewr " -> "EWR". Keeps only letters, at most 3. */
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);

/**
 * One journey on the original trip: a flight plus any connecting legs straight
 * after it (e.g. "EWR to FRA" on day 1 and "Land in Belgrade" on day 2).
 */
export type FlightJourney = {
  /** The first leg's stop id. */
  id: string;
  /** Day of the first leg. */
  dayId: string;
  stopIds: string[];
  legs: Stop[];
  /** Airport codes found in the legs' titles, first and last, for prefilling. */
  from?: string;
  to?: string;
};

/** Flights on a trip, grouped so a connection counts as part of the same journey. */
export function flightJourneys(trip: Trip): FlightJourney[] {
  const out: FlightJourney[] = [];
  let current: FlightJourney | undefined;
  for (const day of trip.days) {
    for (const s of day.stops) {
      if (s.kind !== 'flight') {
        current = undefined;
        continue;
      }
      if (!current) {
        current = { id: s.id, dayId: day.id, stopIds: [], legs: [] };
        out.push(current);
      }
      current.stopIds.push(s.id);
      current.legs.push(s);
    }
  }
  for (const j of out) {
    const codes = j.legs.flatMap((s) => [...s.title.matchAll(/\(([A-Z]{3})\)/g)].map((m) => m[1]));
    if (codes.length) {
      j.from = codes[0];
      j.to = codes.length > 1 ? codes[codes.length - 1] : undefined;
    }
  }
  return out;
}

/** What the traveler types for their own flight. */
export type MyFlight = {
  from: string;
  to: string;
  /** "HH:MM", local time. */
  departTime?: string;
  arriveTime?: string;
  flightNumber?: string;
  /** Booking link, kept only if it's a safe https link. */
  url?: string;
  /** If they've already booked. Only people on the trip see it. */
  confirmationCode?: string;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Tidy "9:05" or "0905" into "09:05". Returns the input unchanged if it can't. */
export function normalizeTime(s: string): string {
  const t = s.trim();
  const m = /^(\d{1,2}):?(\d{2})$/.exec(t);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : t;
}

/** A message for the first problem with a flight, or null when it's fine. */
export function checkFlight(f: MyFlight): string | null {
  if (normalizeCode(f.from).length !== 3 || normalizeCode(f.to).length !== 3)
    return 'Enter both airports as 3-letter codes, for example ORD and SPU.';
  if (normalizeCode(f.from) === normalizeCode(f.to)) return 'The two airports are the same.';
  for (const t of [f.departTime, f.arriveTime]) {
    if (t && !TIME.test(normalizeTime(t))) return 'Enter times as HH:MM, for example 18:05.';
  }
  if (f.url?.trim() && !safeUrl(f.url)) return 'Booking links must start with https://.';
  return null;
}

/**
 * Turn the traveler's flight into a stop. The map pin goes at whichever
 * airport is closer to the rest of the trip, so an inbound flight shows at
 * the arrival airport and a flight home at the departure airport. Codes we
 * don't know use `fallback` (the replaced flight's spot, or a nearby stop).
 */
export function flightStop(f: MyFlight, id: string, me: string, tripCenter: LatLng | undefined, fallback: LatLng): Stop {
  const from = normalizeCode(f.from);
  const to = normalizeCode(f.to);
  const a = findAirport(from);
  const b = findAirport(to);
  const depart = f.departTime ? normalizeTime(f.departTime) : undefined;
  const arrive = f.arriveTime ? normalizeTime(f.arriveTime) : undefined;

  let location = fallback;
  const known = [a, b].filter((x): x is Airport => !!x);
  if (known.length && tripCenter) {
    const nearest = known.reduce((p, q) => (km(p.location, tripCenter) <= km(q.location, tripCenter) ? p : q));
    // A lone known airport far from the trip (the traveler's home) isn't where this pin belongs.
    if (known.length === 2 || km(nearest.location, tripCenter) < 400) location = nearest.location;
  } else if (known.length && !tripCenter) {
    location = (b ?? a)!.location;
  }

  const name = (code: string, ap?: Airport) => (ap ? `${ap.city} (${code})` : code);
  const number = f.flightNumber?.trim().toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 10);
  const notes = [
    number ? `Flight ${number}.` : '',
    arrive ? `Lands ${clock(arrive)}${depart && arrive < depart ? ' the next day' : ''}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const url = safeUrl(f.url) ?? undefined;
  const code = f.confirmationCode?.trim().slice(0, 20);
  const booking: Booking = code
    ? { status: 'booked', confirmationCode: code, paidById: me, ownerId: me, ...(url ? { url } : {}) }
    : { status: 'to_book', ownerId: me, ...(url ? { url } : {}) };

  return {
    id,
    title: `Flight ${name(from, a)} to ${name(to, b)}`,
    kind: 'flight',
    location,
    ...(depart ? { startTime: depart } : {}),
    ...(notes ? { notes } : {}),
    tags: [],
    booking,
    skippedBy: [],
    flight: {
      from,
      to,
      ...(number ? { number } : {}),
      ...(arrive ? { arriveTime: arrive } : {}),
      ...(depart && arrive && arrive < depart ? { arrivesNextDay: true } : {}),
    },
  };
}

/** Average spot of a trip's stops on the ground (not flights), for deciding which airport is "here". */
export function tripCenter(trip: Trip): LatLng | undefined {
  const pts = trip.days.flatMap((d) => d.stops).filter((s) => s.kind !== 'flight').map((s) => s.location);
  if (!pts.length) return undefined;
  return { lat: pts.reduce((n, p) => n + p.lat, 0) / pts.length, lng: pts.reduce((n, p) => n + p.lng, 0) / pts.length };
}

function km(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** "14:35" -> "2:35 PM". */
function clock(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

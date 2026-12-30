/**
 * Expands the sample city guides into PlaceDetails and picks which guide
 * fits a drawn area.
 */
import { distanceKm } from '@/lib/geo';
import type { LatLng } from '@/lib/types';

import type { PlaceDetails, PlacePhoto, PlaceResult } from '../types';
import { barcelona } from './barcelona';
import { generic } from './generic';
import { kyoto } from './kyoto';
import { lisbon } from './lisbon';
import { munich } from './munich';
import { photo } from './photos';
import { rome } from './rome';
import type { HoursPattern, SampleCity, SampleSpot } from './schema';

export const SAMPLE_CITIES: SampleCity[] = [lisbon, munich, rome, kyoto, barcelona];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const HOURS: Record<HoursPattern, string[]> = {
  dinner: ['Closed', '18:30–23:00', '18:30–23:00', '18:30–23:00', '18:30–23:30', '18:30–23:30', 'Closed'],
  'lunch-dinner': ['12:00–15:00, 19:00–23:00', '12:00–15:00, 19:00–23:00', '12:00–15:00, 19:00–23:00', '12:00–15:00, 19:00–23:00', '12:00–15:00, 19:00–23:30', '12:00–23:30', '12:00–16:00'],
  cafe: ['7:30–18:00', '7:30–18:00', '7:30–18:00', '7:30–18:00', '7:30–18:00', '8:00–19:00', '8:00–15:00'],
  bar: ['16:00–00:00', '16:00–00:00', '16:00–00:00', '16:00–01:00', '15:00–02:00', '13:00–02:00', '13:00–23:00'],
  'late-bar': ['Closed', '19:00–01:00', '19:00–01:00', '19:00–02:00', '19:00–03:00', '19:00–03:00', '19:00–00:00'],
  museum: ['Closed', '9:30–18:00', '9:30–18:00', '9:30–18:00', '9:30–21:00', '9:30–18:00', '9:30–18:00'],
  market: ['8:00–20:00', '8:00–20:00', '8:00–20:00', '8:00–20:00', '8:00–22:00', '8:00–22:00', 'Closed'],
  always: Array(7).fill('Open 24 hours'),
  daytime: Array(7).fill('9:00–19:00'),
  tour: Array(7).fill('Several start times daily'),
};

/** Is it open at this local time? Good enough for samples. */
export function openAt(hours: string[], when: Date): boolean | undefined {
  const line = hours[(when.getDay() + 6) % 7];
  if (!line) return undefined;
  if (/24 hours/.test(line)) return true;
  if (/Closed/.test(line)) return false;
  const now = when.getHours() * 60 + when.getMinutes();
  const ranges = [...line.matchAll(/(\d{1,2}):(\d{2})–(\d{1,2}):(\d{2})/g)];
  if (ranges.length === 0) return undefined;
  return ranges.some((m) => {
    const from = +m[1] * 60 + +m[2];
    let to = +m[3] * 60 + +m[4];
    if (to <= from) to += 24 * 60;
    return (now >= from && now < to) || now + 24 * 60 < to;
  });
}

/** The city guide whose center is closest to `near`, if it's within range. */
export function cityFor(near: LatLng): SampleCity | undefined {
  let best: { city: SampleCity; km: number } | undefined;
  for (const city of SAMPLE_CITIES) {
    const km = distanceKm(near, { lat: city.center[0], lng: city.center[1] });
    if (km <= city.radiusKm && (!best || km < best.km)) best = { city, km };
  }
  return best?.city;
}

const pics = (keys: string[]): PlacePhoto[] =>
  keys.map(photo).filter((p): p is PlacePhoto => !!p);

/**
 * Sample ids encode where the place was generated so details can be rebuilt
 * from the id alone: `sample:<city>:<slug>` or, for the generic set,
 * `sample:any@<lat>,<lng>,<name>:<slug>`.
 */
export function expand(city: SampleCity, spot: SampleSpot, anchor?: { at: LatLng; name: string }): PlaceDetails {
  const generic = !!anchor;
  const location = generic
    ? { lat: round(anchor.at.lat + spot.at[0]), lng: round(anchor.at.lng + spot.at[1]) }
    : { lat: spot.at[0], lng: spot.at[1] };
  const cityName = anchor?.name ?? city.name;
  const fill = (s: string) => s.replaceAll('{city}', cityName);
  const id = generic
    ? `sample:any@${round(anchor.at.lat)},${round(anchor.at.lng)},${encodeURIComponent(anchor.name)}:${spot.slug}`
    : `sample:${city.id}:${spot.slug}`;
  const photos = pics(spot.photos);
  const isTour = spot.cat === 'tour';
  const result: PlaceResult = {
    id,
    name: fill(spot.name),
    category: spot.cat,
    location,
    rating: spot.rating,
    reviewCount: spot.count,
    priceLevel: spot.price,
    cuisine: spot.cuisine,
    neighborhood: spot.hood,
    tags: spot.tags,
    summary: fill(spot.summary),
    photo: photos[0],
    provider: isTour ? 'Viator' : 'Google',
    sample: true,
    currency: city.currency,
    ...(spot.tour
      ? {
          priceCents: spot.tour.priceCents,
          durationMinutes: spot.tour.minutes,
          bookingUrl: 'https://www.viator.com/',
        }
      : {}),
  };
  return {
    ...result,
    description: fill(spot.desc),
    photos,
    address: generic ? `${spot.hood}, ${cityName}` : `${spot.hood}, ${city.name}, ${city.country}`,
    hours: HOURS[spot.hours].map((h, i) => `${DAYS[i]}: ${h}`),
    dishes: spot.dishes?.map(([name, key, priceCents, note]) => ({
      name,
      note,
      priceCents,
      photo: photo(key),
    })),
    highlights: spot.tour?.highlights,
    goodToKnow: spot.tips,
    reviews: spot.reviews.map(([author, rating, when, text]) => ({ author, rating, when, text })),
  };
}

function round(n: number) {
  return Math.round(n * 1e4) / 1e4;
}

/** All sample places for an area: a city guide if there is one, else the generic set. */
export function samplePlacesNear(near: LatLng, areaName?: string): PlaceDetails[] {
  const city = cityFor(near);
  if (city) return city.spots.map((s) => expand(city, s));
  const anchor = { at: { lat: round(near.lat), lng: round(near.lng) }, name: (areaName || 'your area').slice(0, 60) };
  return generic.spots.map((s) => expand(generic, s, anchor));
}

export function sampleDetails(id: string): PlaceDetails | undefined {
  const m = /^sample:([^:]+):([^:]+)$/.exec(id);
  if (!m) return undefined;
  const [, where, slug] = m;
  const g = /^any@(-?[\d.]+),(-?[\d.]+),(.*)$/.exec(where);
  if (g) {
    const spot = generic.spots.find((s) => s.slug === slug);
    let name = 'your area';
    try {
      name = decodeURIComponent(g[3]).slice(0, 60) || name;
    } catch {}
    const anchor = { at: { lat: +g[1], lng: +g[2] }, name };
    return spot ? expand(generic, spot, anchor) : undefined;
  }
  const city = SAMPLE_CITIES.find((c) => c.id === where);
  const spot = city?.spots.find((s) => s.slug === slug);
  return city && spot ? expand(city, spot) : undefined;
}

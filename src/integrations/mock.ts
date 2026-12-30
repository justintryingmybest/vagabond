/**
 * Offline stand-ins for paid APIs. Data is illustrative, not real inventory.
 */
import type { LatLng } from '@/lib/types';

import type { LodgingOption } from '@/lib/lodging';

import { sampleDetails, samplePlacesNear } from './sample/build';
import type {
  ExcursionsProvider,
  PlaceDetails,
  LodgingProvider,
  FlightsProvider,
  PlaceResult,
  PlacesProvider,
} from './types';

const jitter = (base: LatLng, i: number): LatLng => ({
  lat: base.lat + Math.sin(i * 1.7) * 0.02,
  lng: base.lng + Math.cos(i * 1.3) * 0.02,
});

export const mockPlaces: PlacesProvider = {
  async search(query, near, interests) {
    const all = samplePlacesNear(near, query).filter((p) => p.category !== 'tour');
    const results: PlaceResult[] = all.map(toResult);
    if (!interests?.length) return results;
    return results.filter((r) => r.tags.some((t) => interests.includes(t)));
  },
  async details(id) {
    return sampleDetails(id);
  },
};

/** Lists only get the summary fields, like a live provider would send. */
function toResult(p: PlaceDetails): PlaceResult {
  const { description, photos, address, hours, dishes, highlights, goodToKnow, reviews, website, ...r } = p;
  return r;
}

export const mockExcursions: ExcursionsProvider = {
  async search(destination, near, interests) {
    const tours = samplePlacesNear(near, destination).filter((p) => p.category === 'tour');
    const picked = interests?.length
      ? [...tours].sort(
          (a, b) =>
            Number(b.tags.some((t) => interests.includes(t))) - Number(a.tags.some((t) => interests.includes(t))),
        )
      : tours;
    return picked.map((t) => ({
      id: t.id,
      placeId: t.id,
      title: t.name,
      location: t.location,
      priceCents: t.priceCents ?? 0,
      currency: t.currency ?? 'USD',
      durationMinutes: t.durationMinutes ?? 120,
      rating: t.rating,
      reviewCount: t.reviewCount,
      bookingUrl: t.bookingUrl ?? 'https://www.viator.com/',
      provider: 'Viator',
      tags: t.tags,
      photo: t.photo,
      sample: true,
    }));
  },
};

export const mockFlights: FlightsProvider = {
  async search(from, to, date) {
    return [0, 1, 2].map((i) => ({
      id: `mock-flight-${i}`,
      carrier: ['Example Air', 'Sample Airways', 'Demo Jet'][i],
      from,
      to,
      departAt: `${date}T0${7 + i * 2}:00`,
      arriveAt: `${date}T1${2 + i * 2}:30`,
      stops: i === 2 ? 1 : 0,
      priceCents: 32900 + i * 4500,
      currency: 'USD',
      bookingUrl: 'https://www.google.com/travel/flights',
    }));
  },
};

const STAYS: Omit<LodgingOption, 'id' | 'location'>[] = [
  { name: 'Hyatt Regency (sample)', type: 'hotel', program: 'hyatt', rating: 4.5, nightlyCents: 24500, bookingUrl: 'https://www.hyatt.com/', provider: 'Hyatt' },
  { name: 'Courtyard by Marriott (sample)', type: 'hotel', program: 'marriott', rating: 4.3, nightlyCents: 19800, bookingUrl: 'https://www.marriott.com/', provider: 'Marriott' },
  { name: 'Hilton Garden Inn (sample)', type: 'hotel', program: 'hilton', rating: 4.4, nightlyCents: 18900, bookingUrl: 'https://www.hilton.com/', provider: 'Hilton' },
  { name: 'Holiday Inn Express (sample)', type: 'hotel', program: 'ihg', rating: 4.1, nightlyCents: 15200, bookingUrl: 'https://www.ihg.com/', provider: 'IHG' },
  { name: 'Independent boutique hotel (sample)', type: 'hotel', rating: 4.8, nightlyCents: 27500, bookingUrl: 'https://www.booking.com/', provider: 'Booking.com' },
  { name: 'Entire apartment near the center (sample)', type: 'rental', rating: 4.9, nightlyCents: 16500, bookingUrl: 'https://www.airbnb.com/', provider: 'Airbnb' },
  { name: 'Social hostel, private room (sample)', type: 'hostel', rating: 4.6, nightlyCents: 6800, bookingUrl: 'https://www.hostelworld.com/', provider: 'Hostelworld' },
];

export const mockLodging: LodgingProvider = {
  async search(near) {
    return STAYS.map((s, i) => ({ ...s, id: `mock-stay-${i}`, location: jitter(near, i + 13) }));
  },
};

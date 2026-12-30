/**
 * Contracts for third-party integrations. Every paid API starts as a mock that
 * implements one of these interfaces; swapping in the real provider means
 * writing one new implementation and changing src/integrations/index.ts.
 *
 * Real implementations must run server-side (Supabase Edge Function or API
 * route) so partner keys never ship in the app bundle.
 */
import type { Interest, LatLng } from '@/lib/types';

export type PlaceCategory =
  | 'restaurant'
  | 'cafe'
  | 'market'
  | 'bar'
  | 'sight'
  | 'museum'
  | 'park'
  | 'tour';

/** An image from the app bundle (require) or a URL, with who made it. */
export type PlacePhoto = {
  source: number | { uri: string };
  alt: string;
  /** e.g. "Jane Doe, CC BY-SA 4.0, via Wikimedia Commons". */
  credit?: string;
  creditUrl?: string;
};

export type PlaceResult = {
  id: string;
  name: string;
  category: PlaceCategory;
  location: LatLng;
  rating?: number;
  reviewCount?: number;
  /** 1 to 4, like $ to $$$$. */
  priceLevel?: 1 | 2 | 3 | 4;
  /** e.g. "Portuguese · Seafood". */
  cuisine?: string;
  neighborhood?: string;
  tags: Interest[];
  /** One line under the name. */
  summary?: string;
  /** Shown in lists. Live providers may leave it out to save photo costs. */
  photo?: PlacePhoto;
  /** Tours and activities. */
  priceCents?: number;
  currency?: string;
  durationMinutes?: number;
  bookingUrl?: string;
  /** Where the data came from, e.g. "Google", "Viator". */
  provider: string;
  /** Made-up data for demos. The UI labels it. */
  sample?: boolean;
};

export type PlaceReview = {
  author: string;
  rating: number;
  /** e.g. "2 weeks ago". */
  when: string;
  text: string;
};

export type PlaceDish = { name: string; note?: string; priceCents?: number; photo?: PlacePhoto };

export type PlaceDetails = PlaceResult & {
  description: string;
  photos: PlacePhoto[];
  address: string;
  /** Seven lines, Monday first, e.g. "Mon: 12:00–23:00" or "Mon: Closed". */
  hours: string[];
  /** Popular dishes or drinks (food and nightlife). */
  dishes?: PlaceDish[];
  /** What a tour includes. */
  highlights?: string[];
  /** Tips like "Book ahead on weekends". */
  goodToKnow?: string[];
  reviews: PlaceReview[];
  website?: string;
};

export interface PlacesProvider {
  search(query: string, near: LatLng, interests?: Interest[]): Promise<PlaceResult[]>;
  details(id: string): Promise<PlaceDetails | undefined>;
}

export type ExcursionResult = {
  id: string;
  title: string;
  location: LatLng;
  priceCents: number;
  currency: string;
  durationMinutes: number;
  rating?: number;
  /** Affiliate deep link for link-out booking. */
  bookingUrl: string;
  provider: string;
  tags: Interest[];
  /** Opens the place page for this tour. */
  placeId?: string;
  photo?: PlacePhoto;
  reviewCount?: number;
  sample?: boolean;
};

export interface ExcursionsProvider {
  search(destination: string, near: LatLng, interests?: Interest[]): Promise<ExcursionResult[]>;
}

export type FlightOffer = {
  id: string;
  carrier: string;
  from: string;
  to: string;
  departAt: string;
  arriveAt: string;
  stops: number;
  priceCents: number;
  currency: string;
  /** Link-out to the airline or an OTA affiliate. */
  bookingUrl: string;
};

export interface FlightsProvider {
  search(from: string, to: string, date: string): Promise<FlightOffer[]>;
}

export type CardProgram = {
  id: string;
  name: string;
  /** Points per dollar by spend category. */
  earn: Partial<Record<'flights' | 'hotels' | 'dining' | 'travel' | 'other', number>>;
};

export type { LodgingOption } from '@/lib/lodging';

export interface LodgingProvider {
  search(near: LatLng): Promise<import('@/lib/lodging').LodgingOption[]>;
}

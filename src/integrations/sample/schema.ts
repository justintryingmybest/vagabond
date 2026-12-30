/**
 * Compact format for the sample city guides. `build.ts` turns these into the
 * PlaceDetails the screens use, so the screens can't tell sample data from a
 * live provider (apart from the "Sample" label).
 *
 * Restaurant, bar, café and tour names and all reviews are invented, so no
 * real business ever shows a made-up rating. Public landmarks keep their real
 * names; their ratings and reviews are still samples.
 */
import type { Interest } from '@/lib/types';

import type { PlaceCategory } from '../types';

/** Opening-hours patterns, expanded to seven lines by build.ts. */
export type HoursPattern =
  | 'dinner'
  | 'lunch-dinner'
  | 'cafe'
  | 'bar'
  | 'late-bar'
  | 'museum'
  | 'market'
  | 'always'
  | 'daytime'
  | 'tour';

/** [author, stars, when, text] */
export type ReviewRow = [string, number, string, string];

/** [name, photo key, price in local cents, note] */
export type DishRow = [string, string, number?, string?];

export type SampleSpot = {
  /** Unique within the city. */
  slug: string;
  name: string;
  cat: PlaceCategory;
  at: [number, number];
  hood: string;
  rating: number;
  count: number;
  price?: 1 | 2 | 3 | 4;
  cuisine?: string;
  tags: Interest[];
  summary: string;
  desc: string;
  /** Keys into photos.ts, best first. */
  photos: string[];
  dishes?: DishRow[];
  reviews: ReviewRow[];
  hours: HoursPattern;
  tips?: string[];
  tour?: { priceCents: number; minutes: number; highlights: string[] };
};

export type SampleCity = {
  id: string;
  name: string;
  country: string;
  currency: string;
  center: [number, number];
  /** Spots farther than this from the center aren't matched. */
  radiusKm: number;
  street: string;
  spots: SampleSpot[];
};

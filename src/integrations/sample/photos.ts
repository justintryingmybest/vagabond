/**
 * Photos for the sample places, stored in assets/sample-places with their
 * metadata (including location) stripped. Keys missing here fall back to a
 * colored placeholder.
 */
import type { PlacePhoto } from '../types';

const TRAVELER = 'TripFork traveler photo';

const PHOTOS: Record<string, PlacePhoto> = {
  pretzel: {
    source: require('@/assets/sample-places/pretzel.jpg'),
    alt: 'Giant pretzels on a silver tray at an outdoor table',
    credit: TRAVELER,
  },
  kaiserschmarrn: {
    source: require('@/assets/sample-places/kaiserschmarrn.jpg'),
    alt: 'Kaiserschmarrn with applesauce, powdered sugar and berries',
    credit: TRAVELER,
  },
};

export function photo(key: string): PlacePhoto | undefined {
  return PHOTOS[key];
}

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
  'schnitzel': {
    source: require('@/assets/sample-places/schnitzel.jpg'),
    alt: 'Schnitzel with potato salad and lingonberry sauce',
    credit: TRAVELER,
  },
  'weisswurst': {
    source: require('@/assets/sample-places/weisswurst.jpg'),
    alt: 'White sausages in a bowl of hot water with chives',
    credit: TRAVELER,
  },
  'truffle-gnocchi': {
    source: require('@/assets/sample-places/truffle-gnocchi.jpg'),
    alt: 'Gnocchi in a creamy truffle sauce with shaved truffle',
    credit: TRAVELER,
  },
  'braised-beef-gnocchi': {
    source: require('@/assets/sample-places/braised-beef-gnocchi.jpg'),
    alt: 'Slow-braised beef in dark gravy with gnocchi',
    credit: TRAVELER,
  },
  'mixed-grill': {
    source: require('@/assets/sample-places/mixed-grill.jpg'),
    alt: 'Mixed grill platter with chicken, sausage, croquettes and fries',
    credit: TRAVELER,
  },
  'peas-ham': {
    source: require('@/assets/sample-places/peas-ham.jpg'),
    alt: 'Spring peas and crispy ham over a bright green pea purée',
    credit: TRAVELER,
  },
  'sage-pasta': {
    source: require('@/assets/sample-places/sage-pasta.jpg'),
    alt: 'Creamy spaghetti with a sage leaf',
    credit: TRAVELER,
  },
  'burrata': {
    source: require('@/assets/sample-places/burrata.jpg'),
    alt: 'Burrata with arugula, cherry tomatoes, pesto and a parmesan crisp',
    credit: TRAVELER,
  },
  'tartare': {
    source: require('@/assets/sample-places/tartare.jpg'),
    alt: 'Tuna tartare with colorful sauces on a slate plate',
    credit: TRAVELER,
  },
  'steak-purees': {
    source: require('@/assets/sample-places/steak-purees.jpg'),
    alt: 'Steak with mushroom sauce and vegetable purées',
    credit: TRAVELER,
  },
  'fish-gnocchi': {
    source: require('@/assets/sample-places/fish-gnocchi.jpg'),
    alt: 'White fish with a bisque sauce and spinach gnocchi',
    credit: TRAVELER,
  },
};

export function photo(key: string): PlacePhoto | undefined {
  return PHOTOS[key];
}

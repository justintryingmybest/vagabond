/**
 * Trips featured at the top of Discover, in their default order (shown
 * before someone picks interests). To feature another trip, publish it with
 * good photos and add an entry here: its id, a cover photo from its own
 * stops, a one-line blurb, and what it's best for, strongest first. `place` is
 * its short name on the Plan tab's starting map.
 */
import type { FeaturedEntry } from '@/lib/featured';

export const FEATURED: FeaturedEntry[] = [
  {
    tripId: 't-croatia-justin',
    place: 'Croatia',
    cover: '/trips/croatia/hvar-harbour.jpg',
    blurb: 'Kayaks in Split, Hvar’s harbour and Dubrovnik’s old walls.',
    goodFor: ['outdoors', 'history', 'nightlife', 'culinary', 'relaxation'],
  },
  {
    tripId: 't-germany-justin',
    place: 'Germany',
    cover: '/trips/germany/neuschwanstein.jpg',
    blurb: 'Fairy-tale castles, Cologne Cathedral and Oktoberfest tents.',
    goodFor: ['history', 'nightlife', 'culinary', 'outdoors'],
  },
  {
    tripId: 't-california-justin',
    place: 'California',
    cover: '/trips/california/sunset-cliffs-golden-hour.jpg',
    blurb: 'San Diego coast, Joshua Tree desert and a Rams game at SoFi.',
    goodFor: ['outdoors', 'museums', 'culinary', 'nightlife', 'shopping'],
  },
];

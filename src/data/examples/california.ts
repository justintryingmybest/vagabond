/**
 * Justin's California trip (Oct 8 to 12, 2026): San Diego, Joshua Tree and
 * Palm Springs, then Los Angeles and the Rams vs Bills Monday night game.
 * Booking codes are SAMPLE tickets. Places with no photos come from his
 * to-do lists and are marked as ideas. Photos: public/trips/california/.
 */
import type { Trip } from '@/lib/types';

import { IDEA, JUSTIN, sampleTicket, stop } from './helpers';

const usd = (code: string, provider: string, price: number, url?: string) => sampleTicket(code, provider, price, 'USD', url);
const photo = (name: string) => `/trips/california/${name}.jpg`;

const P = {
  san: { lat: 32.7338, lng: -117.1933 },
  balboa: { lat: 32.7316, lng: -117.1526 },
  sunsetCliffs: { lat: 32.7186, lng: -117.255 },
  laJollaCove: { lat: 32.85, lng: -117.2713 },
  midway: { lat: 32.7137, lng: -117.1751 },
  gaslamp: { lat: 32.7114, lng: -117.1597 },
  skullRock: { lat: 33.9977, lng: -116.0627 },
  palmSprings: { lat: 33.8236, lng: -116.5466 },
  venice: { lat: 33.985, lng: -118.4695 },
  santaMonicaPier: { lat: 34.0094, lng: -118.4973 },
  normans: { lat: 34.1717, lng: -118.5523 },
  bobsMarket: { lat: 34.0731, lng: -118.2586 },
  echoPark: { lat: 34.0729, lng: -118.2606 },
  weho: { lat: 34.09, lng: -118.3617 },
  sofi: { lat: 33.9535, lng: -118.3392 },
  lax: { lat: 33.9416, lng: -118.4085 },
};

export const californiaTrip: Trip = {
  id: 't-california-justin',
  title: 'San Diego, Joshua Tree and a Rams game in LA',
  destination: 'San Diego to Los Angeles, California',
  country: 'United States',
  coverEmoji: '🌴',
  startDate: '2026-10-08',
  endDate: '2026-10-12',
  visibility: 'public',
  publishedAt: '2026-12-30',
  slug: 'california-san-diego-joshua-tree-la',
  event: { name: 'Rams vs Bills, Monday Night Football', kind: 'sports', when: 'October 12, 2026' },
  authorId: JUSTIN,
  members: [{ userId: JUSTIN, role: 'owner' }],
  blurb: 'A quick five days: the San Diego coast, a desert day, then LA for Monday Night Football. You\'ll want a car the whole way.',
  days: [
    {
      id: 'ca1',
      date: '2026-10-08',
      title: 'San Diego',
      stops: [
        stop({
          id: 'ca1a',
          title: 'Land in San Diego (SAN)',
          kind: 'flight',
          location: P.san,
          startTime: '09:30',
          notes: 'Early flight from Newark.',
          booking: usd('FL1', 'Sample ticket, EWR to SAN, LAX to EWR', 450),
        }),
        stop({ id: 'ca1b', title: 'Pick up the rental car', kind: 'transit', location: P.san, startTime: '10:00', booking: usd('CAR1', 'Sample rental car, SAN pickup, LAX return', 280) }),
        stop({
          id: 'ca1c',
          review: { stars: 4, verdict: 'skippable', note: 'Go in the morning, before it gets warm.' },
          title: 'Balboa Park',
          kind: 'place',
          location: P.balboa,
          startTime: '11:00',
          tags: ['outdoors', 'museums'],
          notes: 'The California Tower, the Japanese Friendship Garden and the Botanical Building. Best in the morning.',
          photos: [photo('balboa-california-tower'), photo('balboa-japanese-garden'), photo('balboa-botanical-building')],
        }),
        stop({
          id: 'ca1d',
          review: { stars: 5, verdict: 'must', note: 'Go for golden hour. One of the best sunsets in town.' },
          title: 'Sunset Cliffs at golden hour',
          kind: 'place',
          location: P.sunsetCliffs,
          startTime: '17:45',
          tags: ['outdoors'],
          photos: [photo('sunset-cliffs-golden-hour'), photo('sunset-cliffs-beach')],
        }),
      ],
    },
    {
      id: 'ca2',
      date: '2026-10-09',
      title: 'La Jolla and downtown',
      stops: [
        stop({
          id: 'ca2a',
          title: 'La Jolla Cove',
          kind: 'place',
          location: P.laJollaCove,
          startTime: '08:30',
          tags: ['outdoors'],
          notes: 'Best in the morning.',
          photos: [photo('la-jolla-coast')],
        }),
        stop({ id: 'ca2b', title: 'USS Midway Museum', kind: 'place', location: P.midway, startTime: '13:00', tags: ['history', 'museums'], notes: IDEA }),
        stop({ id: 'ca2c', title: 'Gaslamp Quarter', kind: 'food', location: P.gaslamp, startTime: '19:00', tags: ['nightlife', 'culinary'], notes: IDEA }),
      ],
    },
    {
      id: 'ca3',
      date: '2026-10-10',
      title: 'Joshua Tree and Palm Springs',
      stops: [
        stop({ id: 'ca3a', title: 'Drive to Joshua Tree', kind: 'transit', location: P.skullRock, startTime: '07:30', notes: 'About 2.5 hours from San Diego.' }),
        stop({
          id: 'ca3b',
          review: { stars: 5, verdict: 'must', note: 'Start early to beat the heat, and bring plenty of water.' },
          title: 'Joshua Tree National Park',
          kind: 'place',
          location: P.skullRock,
          startTime: '10:00',
          tags: ['outdoors'],
          notes: 'Skull Rock, the boulder fields and the Joshua trees.',
          photos: [photo('joshua-tree-skull-rock'), photo('joshua-tree-boulders'), photo('joshua-tree-desert'), photo('joshua-tree-morning')],
        }),
        stop({ id: 'ca3c', title: 'Check in, Palm Springs', kind: 'lodging', location: P.palmSprings, startTime: '16:00' }),
        stop({
          id: 'ca3d',
          review: { stars: 3, verdict: 'skippable' },
          title: 'Dinner downtown in Palm Springs',
          kind: 'food',
          location: P.palmSprings,
          startTime: '19:00',
          tags: ['culinary'],
          photos: [photo('palm-springs')],
        }),
      ],
    },
    {
      id: 'ca4',
      date: '2026-10-11',
      title: 'Los Angeles',
      stops: [
        stop({ id: 'ca4a', title: 'Drive to Los Angeles', kind: 'transit', location: P.venice, startTime: '08:00', notes: 'About 2 to 2.5 hours from Palm Springs.' }),
        stop({ id: 'ca4b', title: 'Venice Beach and Santa Monica Pier', kind: 'place', location: P.santaMonicaPier, startTime: '10:30', tags: ['outdoors'], notes: 'Best in the morning.' }),
        stop({ id: 'ca4c', title: 'Norman’s Rare Guitars', kind: 'place', location: P.normans, startTime: '13:30', tags: ['shopping'], notes: IDEA }),
        stop({ id: 'ca4d', title: 'Echo Park and Bob’s Market', kind: 'place', location: P.echoPark, startTime: '16:00', tags: ['outdoors'], notes: IDEA }),
        stop({ id: 'ca4e', title: 'Stay in West Hollywood or Santa Monica', kind: 'lodging', location: P.weho, startTime: '18:00' }),
      ],
    },
    {
      id: 'ca5',
      date: '2026-10-12',
      title: 'Game day and red-eye home',
      stops: [
        stop({
          id: 'ca5a',
          review: { stars: 5, verdict: 'must', note: 'Buy a parking pass ahead and get there early.' },
          title: 'Rams vs Bills at SoFi Stadium',
          kind: 'excursion',
          location: P.sofi,
          startTime: '17:15',
          tags: ['nightlife'],
          notes: 'Monday Night Football, Week 5. Buy a parking pass ahead.',
          photos: [photo('sofi-stadium'), photo('sofi-stadium-inside')],
          booking: usd('NFL1', 'Sample game ticket and parking pass', 250),
        }),
        stop({
          id: 'ca5b',
          title: 'Red-eye from Los Angeles (LAX) to Newark',
          kind: 'flight',
          location: P.lax,
          startTime: '23:25',
          notes: 'Drop the rental car at LAX first.',
        }),
      ],
    },
  ],
  votes: [],
  expenses: [],
};

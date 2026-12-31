/**
 * Sample data for the beta until Supabase is wired up. Names are placeholders.
 */
import { takeInto } from '@/lib/pieces';
import { forkTrip } from '@/lib/trip-ops';
import type { PlanAnswers, Suggestion } from '@/lib/group';
import type { Stop, Trip, User } from '@/lib/types';

import { californiaTrip } from './examples/california';
import { croatiaTrip, justin } from './examples/croatia';
import { withEstimates } from './examples/estimates';
import { germanyTrip } from './examples/germany';

export const CURRENT_USER_ID = 'u-me';

export const users: User[] = [
  { id: 'u-me', name: 'You', handle: 'you', interests: ['culinary', 'outdoors', 'history'], lodging: 'hotel', loyalty: ['hyatt'] },
  { id: 'u-sam', name: 'Sam', handle: 'sam', interests: ['nightlife', 'culinary'], lodging: 'rental', loyalty: [] },
  { id: 'u-alex', name: 'Alex', handle: 'alex', interests: ['museums', 'art'], lodging: 'hotel', loyalty: ['marriott'] },
  { id: 'u-riley', name: 'Riley', handle: 'riley', interests: ['outdoors'], lodging: 'hostel', loyalty: [] },
  { id: 'u-maya', name: 'Maya', handle: 'maya', interests: ['culinary', 'art'], lodging: 'any', loyalty: ['hilton'] },
  { id: 'u-jordan', name: 'Jordan', handle: 'jordan', interests: ['nightlife', 'outdoors'], lodging: 'rental', loyalty: [] },
  { id: 'u-priya', name: 'Priya', handle: 'priya', interests: ['history', 'museums'], lodging: 'hotel', loyalty: ['ihg'] },
  justin,
];

const stop = (s: Partial<Stop> & Pick<Stop, 'id' | 'title' | 'kind' | 'location'>): Stop => ({
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...s,
});

const baseTrips: Trip[] = [
  // Real trips shared by travelers (src/data/examples/).
  croatiaTrip,
  germanyTrip,
  californiaTrip,
  {
    id: 't-lisbon',
    title: 'Lisbon long weekend',
    destination: 'Lisbon, Portugal',
    country: 'Portugal',
    coverEmoji: '🇵🇹',
    startDate: '2027-04-15',
    endDate: '2027-04-18',
    visibility: 'members',
    authorId: 'u-me',
    members: [
      { userId: 'u-me', role: 'owner' },
      { userId: 'u-sam', role: 'editor' },
      { userId: 'u-alex', role: 'viewer' },
      { userId: 'u-maya', role: 'viewer' },
    ],
    days: [
      {
        id: 'd1',
        date: '2027-04-15',
        title: 'Arrive and Alfama',
        stops: [
          stop({
            id: 's1',
            title: 'Flight to LIS',
            kind: 'flight',
            location: { lat: 38.7742, lng: -9.1342 },
            startTime: '08:10',
            booking: {
              status: 'booked',
              ownerId: 'u-me',
              provider: 'TAP (link-out)',
              confirmationCode: 'K7Q2ZP',
            },
          }),
          stop({
            id: 's2',
            title: 'Castelo de São Jorge',
            kind: 'place',
            location: { lat: 38.7139, lng: -9.1334 },
            startTime: '14:00',
            tags: ['history'],
            booking: { status: 'to_book', ownerId: 'u-alex', priceCents: 1500, currency: 'EUR' },
          }),
          stop({
            id: 's3',
            title: 'Dinner in Alfama',
            kind: 'food',
            location: { lat: 38.7118, lng: -9.1300 },
            startTime: '20:00',
            tags: ['culinary'],
          }),
        ],
      },
      {
        id: 'd2',
        date: '2027-04-16',
        title: 'Belém and Bairro Alto',
        stops: [
          stop({
            id: 's4',
            title: 'MAAT museum',
            kind: 'place',
            location: { lat: 38.6957, lng: -9.1937 },
            startTime: '10:00',
            tags: ['museums', 'art'],
            skippedBy: ['u-sam'],
            booking: {
              status: 'booked',
              ownerId: 'u-alex',
              paidById: 'u-alex',
              priceCents: 2200,
              currency: 'EUR',
              confirmationCode: 'MAAT-55',
            },
          }),
          stop({
            id: 's5',
            title: 'Pastéis de Belém',
            kind: 'food',
            location: { lat: 38.6975, lng: -9.2032 },
            startTime: '12:30',
            tags: ['culinary'],
          }),
          stop({
            id: 's6',
            title: 'Sintra day tour',
            kind: 'excursion',
            location: { lat: 38.7876, lng: -9.3906 },
            startTime: '15:00',
            tags: ['outdoors', 'history'],
            booking: {
              status: 'booked',
              ownerId: 'u-sam',
              provider: 'Viator (mock)',
              url: 'https://www.viator.com/',
              paidById: 'u-sam',
              priceCents: 26700,
              currency: 'EUR',
            },
          }),
          stop({
            id: 's7',
            title: 'Bairro Alto bars',
            kind: 'place',
            location: { lat: 38.7136, lng: -9.1449 },
            startTime: '22:00',
            tags: ['nightlife'],
          }),
        ],
      },
    ],
    votes: [
      {
        id: 'v1',
        question: 'Saturday morning?',
        dayId: 'd2',
        createdById: 'u-sam',
        closed: false,
        options: [
          { id: 'o1', label: 'Surf lesson in Cascais', voterIds: ['u-sam'] },
          { id: 'o2', label: 'LX Factory market', voterIds: ['u-alex'] },
        ],
      },
    ],
    expenses: [
      {
        id: 'e1',
        description: 'Airbnb, 3 nights',
        amountCents: 54000,
        currency: 'USD',
        paidById: 'u-me',
        sharedByIds: ['u-me', 'u-sam', 'u-alex'],
      },
    ],
  },
  {
    id: 't-lisbon-alex',
    title: '3 days of Lisbon viewpoints and food',
    destination: 'Lisbon, Portugal',
    country: 'Portugal',
    coverEmoji: '🚋',
    startDate: '2026-06-10',
    endDate: '2026-06-12',
    visibility: 'public',
    publishedAt: '2026-06-20',
    authorId: 'u-alex',
    members: [{ userId: 'u-alex', role: 'owner' }],
    days: [
      {
        id: 'la1',
        date: '2026-06-10',
        title: 'Viewpoints and tram 28',
        stops: [
          stop({ id: 'la1a', title: 'Miradouro da Senhora do Monte', kind: 'place', location: { lat: 38.7189, lng: -9.1327 }, startTime: '09:00', tags: ['outdoors'] }),
          stop({ id: 'la1b', title: 'Tram 28 to Estrela', kind: 'transit', location: { lat: 38.7139, lng: -9.1394 }, startTime: '11:00', tags: ['history'] }),
          stop({ id: 'la1c', title: 'Time Out Market', kind: 'food', location: { lat: 38.7069, lng: -9.1459 }, startTime: '13:30', tags: ['culinary'] }),
        ],
      },
      {
        id: 'la2',
        date: '2026-06-11',
        title: 'Belém',
        stops: [
          stop({ id: 'la2a', title: 'Jerónimos Monastery', kind: 'place', location: { lat: 38.6979, lng: -9.2068 }, startTime: '10:00', tags: ['history', 'museums'] }),
          stop({ id: 'la2b', title: 'Belém Tower', kind: 'place', location: { lat: 38.6916, lng: -9.216 }, startTime: '13:00', tags: ['history', 'outdoors'] }),
        ],
      },
      {
        id: 'la3',
        date: '2026-06-12',
        title: 'LX Factory and sunset',
        stops: [
          stop({ id: 'la3a', title: 'LX Factory', kind: 'place', location: { lat: 38.7036, lng: -9.1783 }, startTime: '11:00', tags: ['shopping', 'art'] }),
          stop({ id: 'la3b', title: 'Sunset at Miradouro de Santa Catarina', kind: 'place', location: { lat: 38.7094, lng: -9.1476 }, startTime: '19:30', tags: ['outdoors', 'nightlife'] }),
        ],
      },
    ],
    votes: [],
    expenses: [],
  },
  {
    id: 't-oktoberfest',
    title: 'Oktoberfest weekend in Munich',
    destination: 'Munich, Germany',
    country: 'Germany',
    coverEmoji: '🍺',
    startDate: '2025-09-26',
    endDate: '2025-09-28',
    visibility: 'public',
    publishedAt: '2025-10-02',
    authorId: 'u-jordan',
    event: { name: 'Oktoberfest', kind: 'festival', when: 'Late September to early October' },
    members: [{ userId: 'u-jordan', role: 'owner' }],
    days: [
      {
        id: 'ok1',
        date: '2025-09-26',
        title: 'Old town and beer halls',
        stops: [
          stop({ id: 'ok1a', title: 'Marienplatz', kind: 'place', location: { lat: 48.1374, lng: 11.5755 }, startTime: '11:00', tags: ['history'] }),
          stop({ id: 'ok1b', title: 'Viktualienmarkt lunch', kind: 'food', location: { lat: 48.1351, lng: 11.5762 }, startTime: '13:00', tags: ['culinary'] }),
          stop({ id: 'ok1c', title: 'Hofbräuhaus', kind: 'food', location: { lat: 48.1376, lng: 11.5799 }, startTime: '19:00', tags: ['nightlife', 'culinary'] }),
        ],
      },
      {
        id: 'ok2',
        date: '2025-09-27',
        title: 'Wiesn day',
        stops: [
          stop({ id: 'ok2a', title: 'Theresienwiese, early tent entry', kind: 'place', location: { lat: 48.1316, lng: 11.5498 }, startTime: '09:00', tags: ['nightlife'], notes: 'Tents fill by late morning on weekends. Reserve a table months ahead or arrive at opening.' }),
          stop({ id: 'ok2b', title: 'Bavaria statue viewpoint', kind: 'place', location: { lat: 48.1303, lng: 11.5459 }, startTime: '16:00', tags: ['outdoors'] }),
        ],
      },
      {
        id: 'ok3',
        date: '2025-09-28',
        title: 'Recovery day',
        stops: [
          stop({ id: 'ok3a', title: 'Englischer Garten and Eisbach surfers', kind: 'place', location: { lat: 48.1437, lng: 11.5878 }, startTime: '11:00', tags: ['outdoors', 'relaxation'] }),
          stop({ id: 'ok3b', title: 'Deutsches Museum', kind: 'place', location: { lat: 48.1299, lng: 11.5834 }, startTime: '15:00', tags: ['museums'] }),
        ],
      },
    ],
    votes: [],
    expenses: [],
  },
  {
    id: 't-primavera',
    title: 'Primavera Sound and Barcelona beaches',
    destination: 'Barcelona, Spain',
    country: 'Spain',
    coverEmoji: '🎶',
    startDate: '2026-06-04',
    endDate: '2026-06-07',
    visibility: 'public',
    publishedAt: '2026-06-15',
    authorId: 'u-maya',
    event: { name: 'Primavera Sound', kind: 'music', when: 'Early June' },
    members: [{ userId: 'u-maya', role: 'owner' }],
    days: [
      {
        id: 'pr1',
        date: '2026-06-04',
        title: 'Gothic Quarter and tapas',
        stops: [
          stop({ id: 'pr1a', title: 'Barcelona Cathedral', kind: 'place', location: { lat: 41.384, lng: 2.1762 }, startTime: '11:00', tags: ['history'] }),
          stop({ id: 'pr1b', title: 'La Boqueria market', kind: 'food', location: { lat: 41.3817, lng: 2.1716 }, startTime: '13:30', tags: ['culinary'] }),
        ],
      },
      {
        id: 'pr2',
        date: '2026-06-05',
        title: 'Festival night one',
        stops: [
          stop({ id: 'pr2a', title: 'Barceloneta beach', kind: 'place', location: { lat: 41.3784, lng: 2.1925 }, startTime: '12:00', tags: ['outdoors', 'relaxation'] }),
          stop({ id: 'pr2b', title: 'Parc del Fòrum, festival grounds', kind: 'place', location: { lat: 41.4106, lng: 2.2266 }, startTime: '18:00', tags: ['nightlife'] }),
        ],
      },
      {
        id: 'pr3',
        date: '2026-06-06',
        title: 'Gaudí and festival night two',
        stops: [
          stop({ id: 'pr3a', title: 'Sagrada Família', kind: 'place', location: { lat: 41.4036, lng: 2.1744 }, startTime: '10:00', tags: ['history', 'art'], booking: { status: 'to_book', url: 'https://www.viator.com/', provider: 'Viator (mock)' } }),
          stop({ id: 'pr3b', title: 'Parc del Fòrum, festival grounds', kind: 'place', location: { lat: 41.4106, lng: 2.2266 }, startTime: '19:00', tags: ['nightlife'] }),
        ],
      },
    ],
    votes: [],
    expenses: [],
  },
  {
    id: 't-kyoto',
    title: '5 days of Kyoto temples and food',
    destination: 'Kyoto, Japan',
    country: 'Japan',
    coverEmoji: '⛩️',
    startDate: '2026-03-02',
    endDate: '2026-03-06',
    visibility: 'public',
    publishedAt: '2026-03-12',
    authorId: 'u-riley',
    members: [{ userId: 'u-riley', role: 'owner' }],
    days: [
      {
        id: 'k1',
        date: '2026-03-02',
        title: 'Higashiyama',
        stops: [
          stop({
            id: 'k1a',
            title: 'Kiyomizu-dera at opening',
            kind: 'place',
            location: { lat: 34.9949, lng: 135.785 },
            startTime: '06:30',
            tags: ['history'],
            notes: 'Go at opening; it is packed by 10.',
          }),
          stop({
            id: 'k1b',
            title: 'Nishiki Market',
            kind: 'food',
            location: { lat: 35.005, lng: 135.7649 },
            startTime: '12:00',
            tags: ['culinary'],
          }),
          stop({
            id: 'k1c',
            title: 'Gion evening walk',
            kind: 'place',
            location: { lat: 35.0037, lng: 135.7788 },
            startTime: '18:30',
            tags: ['history', 'nightlife'],
          }),
        ],
      },
      {
        id: 'k2',
        date: '2026-03-03',
        title: 'Arashiyama',
        stops: [
          stop({
            id: 'k2a',
            title: 'Bamboo grove',
            kind: 'place',
            location: { lat: 35.017, lng: 135.6713 },
            startTime: '07:00',
            tags: ['outdoors'],
          }),
          stop({
            id: 'k2b',
            title: 'Fushimi Inari hike',
            kind: 'place',
            location: { lat: 34.9671, lng: 135.7727 },
            startTime: '15:00',
            tags: ['outdoors', 'history'],
          }),
        ],
      },
    ],
    votes: [],
    expenses: [],
  },
];

/** With TripFork's rough cost estimates on their stops (examples/estimates.ts). */
const estimated: Trip[] = baseTrips.map(withEstimates);

const publishedAs = (t: Trip, publishedAt: string, extra: Partial<Trip> = {}): Trip => ({ ...t, visibility: 'public', publishedAt, ...extra });
const addTo = (t: Trip, dayId: string, s: Stop): Trip => ({
  ...t,
  days: t.days.map((d) => (d.id === dayId ? { ...d, stops: [...d.stops, s] } : d)),
});

/**
 * Placeholder travelers' published forks of Alex's Lisbon trip, so the demo's
 * fork tree has something to show: a fork, a fork of that fork, and a trip
 * that took one of its days (src/lib/pieces.ts). Not Justin's trips.
 */
function demoForks(all: Trip[]): Trip[] {
  const lisbon = all.find((t) => t.id === 't-lisbon-alex');
  if (!lisbon) return [];
  let maya = forkTrip(lisbon, 't-lisbon-maya', 'u-maya', {
    title: 'Lisbon in two days',
    startDate: '2026-09-03',
    dropDayIds: ['la3'],
    dropStopIds: ['la1b'],
    authorName: 'Alex',
  });
  maya = addTo(maya, 'la2', stop({ id: 'lm2c', title: 'Pastéis de Belém', kind: 'food', location: { lat: 38.6975, lng: -9.2032 }, startTime: '12:00', tags: ['culinary'] }));
  maya = publishedAs(maya, '2026-09-12', {
    coverEmoji: '🥐',
    forkNote: 'Tram 28 had a long line by ten, so we walked to Estrela instead. Your viewpoint order was spot on.',
  });

  let riley = forkTrip(maya, 't-lisbon-riley', 'u-riley', { title: 'Lisbon on a budget', startDate: '2026-10-15', authorName: 'Maya' });
  riley = addTo(riley, 'la1', stop({ id: 'lr1d', title: 'Sunset at Cristo Rei', kind: 'place', location: { lat: 38.6787, lng: -9.1713 }, startTime: '19:00', tags: ['outdoors'] }));
  riley = publishedAs(riley, '2026-10-25', { coverEmoji: '🌅', forkNote: 'Two days was right for us. Added Cristo Rei for sunset, worth the ferry.' });

  const porto: Trip = {
    id: 't-porto-priya',
    title: 'Porto, plus a day in Lisbon',
    destination: 'Porto, Portugal',
    country: 'Portugal',
    coverEmoji: '🍷',
    startDate: '2026-06-20',
    endDate: '2026-06-21',
    visibility: 'private',
    authorId: 'u-priya',
    members: [{ userId: 'u-priya', role: 'owner' }],
    days: [
      {
        id: 'pp1',
        date: '2026-06-20',
        title: 'Ribeira and the bridge',
        stops: [
          stop({ id: 'pp1a', title: 'Ribeira waterfront', kind: 'place', location: { lat: 41.1405, lng: -8.6132 }, startTime: '10:00', tags: ['history'] }),
          stop({ id: 'pp1b', title: 'Walk across Dom Luís I Bridge', kind: 'place', location: { lat: 41.1399, lng: -8.6094 }, startTime: '12:00', tags: ['outdoors'] }),
        ],
      },
      {
        id: 'pp2',
        date: '2026-06-21',
        title: 'Port cellars',
        stops: [stop({ id: 'pp2a', title: 'Port tasting in Gaia', kind: 'food', location: { lat: 41.1373, lng: -8.6125 }, startTime: '15:00', tags: ['culinary'] })],
      },
    ],
    votes: [],
    expenses: [],
  };
  const mixed = publishedAs(takeInto(porto, lisbon, 'Alex', { dayIds: ['la2'] }, { atEnd: true }, 'pp-la2'), '2026-07-02');
  return [maya, riley, mixed];
}

export const seedTrips: Trip[] = [...estimated, ...demoForks(estimated)];

export const seedForkCounts: Record<string, number> = {
  't-kyoto': 42,
  't-lisbon-alex': 18,
  't-lisbon-maya': 3,
  't-oktoberfest': 35,
  't-primavera': 9,
};

/** Forks in the last 7 days, which drives "Trending". */
export const seedRecentForks: Record<string, number> = {
  't-oktoberfest': 14,
  't-primavera': 6,
  't-lisbon-alex': 4,
  't-kyoto': 1,
};

/** Planning together in the demo: each traveler's answers, and suggested stops. */
export type DemoGroup = { answers: Record<string, PlanAnswers>; suggestions: Suggestion[] };

const april = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `2027-04-${String(from + i).padStart(2, '0')}`);

/** The Lisbon sample: three of four have answered, and Alex's suggestion splits the group. */
export const seedGroups: Record<string, DemoGroup> = {
  't-lisbon': {
    answers: {
      'u-me': { freeDays: [...april(9, 11), ...april(15, 18)], home: 'BOS', pace: 'balanced', interests: ['culinary', 'outdoors', 'history'], budget: 2 },
      'u-sam': {
        freeDays: [...april(2, 4), ...april(15, 18), ...april(23, 25)],
        home: 'SFO',
        pace: 'relaxed',
        interests: ['nightlife', 'culinary'],
        mustDo: 'Sintra day trip',
        avoid: 'No 6am starts',
        budget: 2,
      },
      'u-alex': {
        freeDays: [...april(3, 4), ...april(8, 11), ...april(14, 19)],
        home: 'BOS',
        pace: 'relaxed',
        interests: ['museums', 'art', 'culinary'],
        avoid: 'Long hikes',
        budget: 1,
      },
    },
    suggestions: [
      {
        id: 'g-fado',
        byId: 'u-alex',
        dayId: 'd2',
        stop: { title: 'Fado dinner in Alfama', kind: 'food', location: { lat: 38.7114, lng: -9.13 }, tags: ['culinary'], startTime: '21:00' },
        insteadOf: 's7',
        up: ['u-alex'],
        down: ['u-sam'],
        status: 'open',
        createdAt: '2026-12-30T18:00:00Z',
      },
      {
        id: 'g-sunset',
        byId: 'u-alex',
        dayId: 'd1',
        stop: { title: 'Sunset at Miradouro da Senhora do Monte', kind: 'place', location: { lat: 38.7193, lng: -9.1326 }, tags: ['outdoors'], startTime: '19:30' },
        up: ['u-alex', 'u-sam'],
        down: [],
        status: 'open',
        createdAt: '2026-12-30T18:05:00Z',
      },
    ],
  },
};

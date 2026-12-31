/**
 * A real trip, shared by Justin from his own notes and photos (Aug 28 to
 * Sep 8, 2026), published as an example anyone can open and fork.
 *
 * Rules for this file:
 * - Places, times and order come from Justin's notes. Gaps (travel legs,
 *   likely times) are filled with reasonable guesses, which are listed in
 *   the PR so he can correct them.
 * - Booking codes and prices on flights, ferries and tours are SAMPLE
 *   tickets for testing. Codes start with "SAMPLE" so nobody mistakes them
 *   for real bookings. No ratings or reviews for real businesses.
 * - Photos live in public/trips/croatia/, with location data removed and no
 *   identifiable wedding guests.
 */
import type { Stop, Trip, User } from '@/lib/types';

const AUTHOR = 'u-justin';

const stop = (s: Partial<Stop> & Pick<Stop, 'id' | 'title' | 'kind' | 'location'>): Stop => ({
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...s,
});

/** A sample ticket: clearly fake code, round sample price, paid by the author. */
const sample = (code: string, provider: string, priceEur: number, url?: string): Stop['booking'] => ({
  status: 'booked',
  ownerId: AUTHOR,
  paidById: AUTHOR,
  provider,
  url,
  confirmationCode: `SAMPLE-${code}`,
  priceCents: priceEur * 100,
  currency: 'EUR',
});

const photo = (name: string) => `/trips/croatia/${name}.jpg`;

const P = {
  ewr: { lat: 40.6895, lng: -74.1745 },
  beg: { lat: 44.8184, lng: 20.3091 },
  loznica: { lat: 44.5333, lng: 19.2258 },
  spu: { lat: 43.5389, lng: 16.298 },
  splitOldTown: { lat: 43.5081, lng: 16.4402 },
  splitPort: { lat: 43.5033, lng: 16.4428 },
  plitvice: { lat: 44.9037, lng: 15.609 },
  hvarHarbour: { lat: 43.1722, lng: 16.4419 },
  hvarTown: { lat: 43.1728, lng: 16.4432 },
  fortica: { lat: 43.1755, lng: 16.4406 },
  hulaHula: { lat: 43.1653, lng: 16.4307 },
  gruz: { lat: 42.661, lng: 18.0848 },
  cava: { lat: 42.6425, lng: 18.105 },
  srd: { lat: 42.6475, lng: 18.1112 },
  stradun: { lat: 42.641, lng: 18.11 },
  holyBurek: { lat: 42.641177, lng: 18.107668 },
  buza: { lat: 42.6393, lng: 18.1092 },
  pileGate: { lat: 42.6418, lng: 18.1066 },
  copacabana: { lat: 42.6608, lng: 18.0625 },
  tajMahal: { lat: 42.6406, lng: 18.1087 },
  dbv: { lat: 42.5614, lng: 18.2682 },
};

export const justin: User = {
  id: AUTHOR,
  name: 'Justin',
  handle: 'justin',
  interests: ['outdoors', 'nightlife', 'culinary', 'history'],
  lodging: 'rental',
  loyalty: [],
};

export const croatiaTrip: Trip = {
  id: 't-croatia-justin',
  title: 'Euro summer: a Serbian wedding, then Split to Dubrovnik',
  destination: 'Split to Dubrovnik, Croatia',
  country: 'Croatia',
  coverEmoji: '🇭🇷',
  startDate: '2026-08-28',
  endDate: '2026-09-08',
  visibility: 'public',
  publishedAt: '2026-12-30',
  slug: 'croatia-split-hvar-dubrovnik',
  anchor: {
    id: 'wedding',
    kind: 'wedding',
    title: 'Serbian Orthodox wedding',
    date: '2026-08-30',
    startTime: '11:00',
    location: P.loznica,
    area: 'Near Loznica, Serbia',
    // Justin chose to show the wedding on the public page (no guest names or venue).
    private: false,
  },
  authorId: AUTHOR,
  members: [{ userId: AUTHOR, role: 'owner' }],
  days: [
    {
      id: 'hr1',
      date: '2026-08-28',
      title: 'Fly out',
      stops: [
        stop({
          id: 'hr1a',
          title: 'Flight Newark (EWR) to Frankfurt (FRA)',
          kind: 'flight',
          location: P.ewr,
          startTime: '18:00',
          notes: 'Overnight, connecting in Frankfurt to Belgrade.',
          booking: sample('FL1', 'Sample ticket, EWR to FRA to BEG', 900),
        }),
      ],
    },
    {
      id: 'hr2',
      date: '2026-08-29',
      title: 'Belgrade to the wedding town',
      stops: [
        stop({
          id: 'hr2a',
          title: 'Land in Belgrade (BEG)',
          kind: 'flight',
          location: P.beg,
          startTime: '12:25',
          notes: 'Connection from Frankfurt, on the same ticket.',
        }),
        stop({
          id: 'hr2b',
          title: 'Pick up the rental car',
          kind: 'transit',
          location: P.beg,
          startTime: '13:15',
          booking: sample('CAR1', 'Sample rental car', 180),
        }),
        stop({
          id: 'hr2c',
          title: 'Drive to Loznica',
          kind: 'transit',
          location: P.loznica,
          startTime: '14:00',
          notes: 'Western Serbia, near the Drina and the Bosnian border.',
        }),
        stop({
          id: 'hr2d',
          title: 'Wedding welcome party',
          kind: 'place',
          location: P.loznica,
          startTime: '18:00',
          tags: ['nightlife'],
          notes: 'A friend’s wedding. When you fork, plan around your own event’s date or leave the wedding out.',
          anchorId: 'wedding',
        }),
      ],
    },
    {
      id: 'hr3',
      date: '2026-08-30',
      title: 'The wedding',
      stops: [
        stop({
          id: 'hr3a',
          title: 'Serbian Orthodox wedding',
          kind: 'place',
          location: P.loznica,
          startTime: '11:00',
          tags: ['history'],
          notes: 'Ceremony in a frescoed monastery church, with a brass band outside.',
          anchorId: 'wedding',
          photos: [photo('serbia-church')],
        }),
      ],
    },
    {
      id: 'hr4',
      date: '2026-08-31',
      title: 'Fly to Split',
      stops: [
        stop({
          id: 'hr4a',
          title: 'Drive back to Belgrade airport and return the car',
          kind: 'transit',
          location: P.beg,
          startTime: '09:00',
        }),
        stop({
          id: 'hr4b',
          title: 'Flight Belgrade (BEG) to Split (SPU)',
          kind: 'flight',
          location: P.spu,
          startTime: '13:30',
          notes: 'Lands 2:35 PM.',
          booking: sample('FL2', 'Sample ticket, BEG to SPU', 120),
        }),
        stop({
          id: 'hr4c',
          title: 'Check in, Split',
          kind: 'lodging',
          location: P.splitOldTown,
          startTime: '17:00',
          notes: 'Check-in from 5 PM. Stay near the old town.',
        }),
      ],
    },
    {
      id: 'hr5',
      date: '2026-09-01',
      title: 'Split',
      stops: [
        stop({
          id: 'hr5a',
          review: { verdict: 'must' },
          title: 'Explore Diocletian’s Palace and the old town',
          kind: 'place',
          location: P.splitOldTown,
          startTime: '10:00',
          tags: ['history'],
          notes: 'The Peristyle and the cathedral bell tower, then the Riva waterfront.',
          photos: [photo('split-cathedral'), photo('split-street')],
        }),
        stop({
          id: 'hr5b',
          title: 'Evening kayaking with Split Kayaks',
          kind: 'excursion',
          location: P.splitOldTown,
          startTime: '19:00',
          tags: ['outdoors'],
          notes: 'Lit-up clear kayaks after dark. Booked through Viator; the meeting point is on the booking.',
          photos: [photo('split-kayaks')],
          booking: sample('KAY1', 'Viator, Split Kayaks', 50, 'https://www.viator.com/'),
        }),
      ],
    },
    {
      id: 'hr6',
      date: '2026-09-02',
      title: 'Plitvice Lakes',
      stops: [
        stop({
          id: 'hr6a',
          review: { verdict: 'must' },
          title: 'Plitvice Lakes day trip with Pomalo Tours',
          kind: 'excursion',
          location: P.plitvice,
          startTime: '07:00',
          tags: ['outdoors'],
          notes: 'Full day from Split: boardwalks past the waterfalls and turquoise lakes.',
          photos: [photo('plitvice-falls'), photo('plitvice-lake')],
          booking: sample('PLT1', 'Pomalo Tours', 90),
        }),
      ],
    },
    {
      id: 'hr7',
      date: '2026-09-03',
      title: 'Ferry to Hvar',
      stops: [
        stop({
          id: 'hr7a',
          title: 'Ferry Split to Hvar',
          kind: 'transit',
          location: P.hvarHarbour,
          startTime: '11:00',
          notes: 'About 1.5 hours from Split harbour.',
          photos: [photo('hvar-harbour')],
          booking: sample('FRY1', 'Sample ferry ticket', 25),
        }),
        stop({
          id: 'hr7b',
          title: 'Check in at Anatota',
          kind: 'lodging',
          location: P.hvarTown,
          startTime: '16:00',
          notes: 'Check-in 4 to 8 PM.',
        }),
        stop({
          id: 'hr7c',
          review: { verdict: 'must' },
          title: 'Sunset at the Fortress (Fortica)',
          kind: 'place',
          location: P.fortica,
          startTime: '19:00',
          tags: ['history', 'outdoors'],
          notes: 'Walk up from town for sunset over the harbour and the Pakleni islands.',
        }),
        stop({
          id: 'hr7d',
          title: 'Dinner in Hvar town',
          kind: 'food',
          location: P.hvarTown,
          startTime: '20:30',
          tags: ['culinary'],
        }),
      ],
    },
    {
      id: 'hr8',
      date: '2026-09-04',
      title: 'Island hopping',
      stops: [
        stop({
          id: 'hr8a',
          review: { verdict: 'must' },
          title: 'Speedboat island hopping',
          kind: 'excursion',
          location: P.hvarHarbour,
          startTime: '10:30',
          tags: ['outdoors'],
          notes: 'Leaves from Hvar harbour.',
          booking: sample('BOAT1', 'Sample speedboat tour', 110),
        }),
        stop({
          id: 'hr8b',
          review: { verdict: 'skippable' },
          title: 'Hula Hula beach bar',
          kind: 'food',
          location: P.hulaHula,
          startTime: '18:00',
          tags: ['nightlife'],
          notes: 'Sunset drinks west of town.',
        }),
      ],
    },
    {
      id: 'hr9',
      date: '2026-09-05',
      title: 'Ferry to Dubrovnik',
      stops: [
        stop({
          id: 'hr9a',
          title: 'Ferry Hvar to Dubrovnik',
          kind: 'transit',
          location: P.gruz,
          startTime: '09:00',
          notes: '3 to 4 hours, into Gruž port.',
          booking: sample('FRY2', 'Sample ferry ticket', 50),
        }),
        stop({
          id: 'hr9b',
          title: 'Apartments Cava Dubrovnik',
          kind: 'lodging',
          location: P.cava,
          startTime: '14:00',
          notes: 'Check-in 2 PM at the earliest. A few minutes’ walk to Pile Gate.',
        }),
      ],
    },
    {
      id: 'hr10',
      date: '2026-09-06',
      title: 'Dubrovnik old town',
      stops: [
        stop({
          id: 'hr10a',
          review: { verdict: 'skippable' },
          title: 'Panorama Restaurant, top of the cable car',
          kind: 'food',
          location: P.srd,
          startTime: '10:30',
          tags: ['culinary', 'outdoors'],
          notes: 'On Mount Srđ, looking straight down on the old town.',
          photos: [photo('dubrovnik-from-srd')],
        }),
        stop({
          id: 'hr10b',
          title: 'Explore the old town',
          kind: 'place',
          location: P.stradun,
          startTime: '13:00',
          tags: ['history'],
        }),
        stop({
          id: 'hr10c',
          title: 'Holy Burek',
          kind: 'food',
          location: P.holyBurek,
          startTime: '15:00',
          tags: ['culinary'],
          notes: 'Burek on Od Puča in the old town.',
        }),
        stop({
          id: 'hr10d',
          title: 'Buža Bar',
          kind: 'food',
          location: P.buza,
          startTime: '18:30',
          tags: ['nightlife'],
          notes: 'Drinks on the rocks outside the city walls.',
        }),
      ],
    },
    {
      id: 'hr11',
      date: '2026-09-07',
      title: 'Walls and beach club',
      stops: [
        stop({
          id: 'hr11a',
          review: { verdict: 'must' },
          title: 'Walk the city walls early',
          kind: 'place',
          location: P.pileGate,
          startTime: '08:00',
          tags: ['history', 'outdoors'],
          notes: 'Go early, before the heat and the crowds. The Dubrovnik Pass covers the walls, city museums and buses.',
          booking: sample('DUP1', 'Dubrovnik Pass', 35, 'https://www.dubrovnikpass.com/'),
        }),
        stop({
          id: 'hr11b',
          review: { verdict: 'skippable' },
          title: 'Beach club',
          kind: 'place',
          location: P.copacabana,
          startTime: '12:00',
          tags: ['relaxation'],
          notes: 'Options: Copacabana Beach on Babin Kuk, Coral Beach Club, or Val di Breno (sushi and sunbeds on Srebreno beach in Mlini).',
          booking: {
            status: 'to_book',
            provider: 'Copacabana Beach',
            url: 'https://thebeachdubrovnik.com/products/copacabana-beach-sunset-champagne-cruise',
          },
        }),
        stop({
          id: 'hr11c',
          title: 'Dinner at Taj Mahal',
          kind: 'food',
          location: P.tajMahal,
          startTime: '17:30',
          tags: ['culinary'],
          notes: 'Bosnian food in the old town.',
        }),
      ],
    },
    {
      id: 'hr12',
      date: '2026-09-08',
      title: 'Fly home',
      stops: [
        stop({
          id: 'hr12a',
          title: 'Flight Dubrovnik (DBV) to Newark (EWR)',
          kind: 'flight',
          location: P.dbv,
          startTime: '12:00',
          notes: 'Direct.',
          booking: sample('FL3', 'Sample ticket, DBV to EWR', 650),
        }),
      ],
    },
  ],
  votes: [],
  expenses: [],
};

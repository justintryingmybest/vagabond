/**
 * Justin's Germany trip (Sep 26 to Oct 6, 2024): family visits near
 * Düsseldorf and Stuttgart, Oktoberfest, the castles, and a Frankfurt game.
 * Family and friends are left unnamed on purpose. Booking codes are SAMPLE
 * tickets. Photos: public/trips/germany/ (location data removed).
 */
import type { Trip } from '@/lib/types';

import { JUSTIN, sampleTicket, stop } from './helpers';

const eur = (code: string, provider: string, price: number, url?: string) => sampleTicket(code, provider, price, 'EUR', url);
const photo = (name: string) => `/trips/germany/${name}.jpg`;

const P = {
  ewr: { lat: 40.6895, lng: -74.1745 },
  fra: { lat: 50.0379, lng: 8.5622 },
  frankfurtHbf: { lat: 50.1071, lng: 8.6638 },
  koelnDom: { lat: 50.9413, lng: 6.9583 },
  duesseldorf: { lat: 51.2277, lng: 6.7735 },
  stuttgart: { lat: 48.7758, lng: 9.1829 },
  stuttgartHbf: { lat: 48.784, lng: 9.1817 },
  muenchenHbf: { lat: 48.1402, lng: 11.56 },
  marienplatz: { lat: 48.1374, lng: 11.5755 },
  hofbraeuhaus: { lat: 48.1376, lng: 11.5799 },
  heiligGeist: { lat: 48.1357, lng: 11.577 },
  linderhof: { lat: 47.5713, lng: 10.9606 },
  neuschwanstein: { lat: 47.5576, lng: 10.7498 },
  wiesn: { lat: 48.1316, lng: 11.5498 },
  roemer: { lat: 50.1106, lng: 8.6821 },
  stadium: { lat: 50.0686, lng: 8.6455 },
};

export const germanyTrip: Trip = {
  id: 't-germany-justin',
  title: 'Family, castles and Oktoberfest: 11 days in Germany',
  destination: 'Frankfurt, Düsseldorf, Stuttgart and Munich',
  country: 'Germany',
  coverEmoji: '🇩🇪',
  startDate: '2024-09-26',
  endDate: '2024-10-06',
  visibility: 'public',
  publishedAt: '2026-12-30',
  slug: 'germany-family-castles-oktoberfest',
  event: { name: 'Oktoberfest', kind: 'festival', when: 'Late September to early October' },
  authorId: JUSTIN,
  members: [{ userId: JUSTIN, role: 'owner' }],
  blurb: 'Trains between cities, with Munich as the base for Oktoberfest and a guided castles day trip that took care of tickets and transport.',
  days: [
    {
      id: 'de1',
      date: '2024-09-26',
      title: 'Fly out',
      stops: [
        stop({
          id: 'de1a',
          title: 'Flight Newark (EWR) to Frankfurt (FRA)',
          kind: 'flight',
          location: P.ewr,
          startTime: '19:30',
          notes: 'Overnight; lands 9:10 AM.',
          booking: sampleTicket('FL1', 'Sample ticket, EWR to FRA round trip', 850, 'USD'),
        }),
      ],
    },
    {
      id: 'de2',
      date: '2024-09-27',
      title: 'Cologne on the way to Düsseldorf',
      stops: [
        stop({ id: 'de2a', title: 'Land in Frankfurt (FRA)', kind: 'flight', location: P.fra, startTime: '09:10' }),
        stop({
          id: 'de2b',
          title: 'Train Frankfurt Airport to Cologne',
          kind: 'transit',
          location: P.koelnDom,
          startTime: '10:30',
          notes: 'ICE from the airport station. Frankfurt to Düsseldorf is about 2 hours in all.',
          booking: eur('DB1', 'Sample Deutsche Bahn ticket', 60, 'https://www.bahn.com/'),
        }),
        stop({
          id: 'de2c',
          review: { stars: 5, verdict: 'must', note: 'Right outside the station, so it\'s an easy stop on the way.' },
          title: 'Coffee and Cologne Cathedral',
          kind: 'place',
          location: P.koelnDom,
          startTime: '11:30',
          tags: ['history'],
          notes: 'The cathedral is right outside Köln Hbf, so it’s an easy break in the journey.',
          photos: [photo('cologne-cathedral')],
        }),
        stop({ id: 'de2d', title: 'Train on to Düsseldorf', kind: 'transit', location: P.duesseldorf, startTime: '13:00' }),
        stop({ id: 'de2e', title: 'Family time near Düsseldorf', kind: 'place', location: P.duesseldorf, startTime: '14:00', notes: 'Visiting family. Swap in your own plans when you fork.' }),
      ],
    },
    {
      id: 'de3',
      date: '2024-09-28',
      title: 'Düsseldorf, then south',
      stops: [
        stop({ id: 'de3a', title: 'Family time near Düsseldorf', kind: 'place', location: P.duesseldorf, startTime: '10:00' }),
        stop({
          id: 'de3b',
          title: 'Evening train to Stuttgart',
          kind: 'transit',
          location: P.stuttgartHbf,
          startTime: '18:00',
          notes: 'About 3 hours, through Frankfurt. Sunday morning works too, depending on the schedule.',
          booking: eur('DB2', 'Sample Deutsche Bahn ticket', 70, 'https://www.bahn.com/'),
        }),
      ],
    },
    {
      id: 'de4',
      date: '2024-09-29',
      title: 'Stuttgart',
      stops: [stop({ id: 'de4a', title: 'Family time near Stuttgart', kind: 'place', location: P.stuttgart, startTime: '10:00', notes: 'Visiting family. Swap in your own plans when you fork.' })],
    },
    {
      id: 'de5',
      date: '2024-09-30',
      title: 'Stuttgart',
      stops: [stop({ id: 'de5a', title: 'Family time near Stuttgart', kind: 'place', location: P.stuttgart, startTime: '10:00', tags: ['relaxation'], photos: [photo('family-dog')] })],
    },
    {
      id: 'de6',
      date: '2024-10-01',
      title: 'Train to Munich',
      stops: [
        stop({ id: 'de6a', title: 'Morning with family', kind: 'place', location: P.stuttgart, startTime: '09:00' }),
        stop({
          id: 'de6b',
          title: 'Train Stuttgart to Munich',
          kind: 'transit',
          location: P.muenchenHbf,
          startTime: '12:00',
          notes: 'About 2.5 hours.',
          booking: eur('DB3', 'Sample Deutsche Bahn ticket', 50, 'https://www.bahn.com/'),
        }),
        stop({
          id: 'de6c',
          review: { stars: 4, note: 'Catch the Glockenspiel if you can.' },
          title: 'Marienplatz and the New Town Hall',
          kind: 'place',
          location: P.marienplatz,
          startTime: '16:00',
          tags: ['history'],
          photos: [photo('marienplatz')],
        }),
        stop({
          id: 'de6d',
          review: { stars: 3, verdict: 'skippable', note: 'Classic and touristy. Fine to skip with Oktoberfest coming up.' },
          title: 'Dinner at the Hofbräuhaus',
          kind: 'food',
          location: P.hofbraeuhaus,
          startTime: '19:00',
          tags: ['culinary', 'nightlife'],
          photos: [photo('hofbraeuhaus')],
        }),
      ],
    },
    {
      id: 'de7',
      blurb: 'A guided day trip from Munich. The guide handled entry tickets and transport, so there were no trains to sort out. Expect a long day.',
      date: '2024-10-02',
      title: 'Castles day trip',
      stops: [
        stop({
          id: 'de7a',
          review: { stars: 4, verdict: 'skippable', note: 'Beautiful gardens. The one to drop if you\'d rather do Neuschwanstein on its own.' },
          title: 'Linderhof Palace',
          kind: 'excursion',
          location: P.linderhof,
          startTime: '09:30',
          tags: ['history'],
          notes: 'Guided day trip from Munich, paired with Neuschwanstein.',
          photos: [photo('linderhof')],
          booking: eur('CAS1', 'Sample castles day tour', 80),
        }),
        stop({
          id: 'de7b',
          review: { stars: 5, verdict: 'must', note: 'We went with a guided day trip. Our guide was very knowledgeable and got us entry tickets to everything. The walking isn\'t hard, but expect a long day.' },
          title: 'Neuschwanstein Castle',
          kind: 'place',
          location: P.neuschwanstein,
          startTime: '14:00',
          tags: ['history', 'outdoors'],
          photos: [photo('neuschwanstein')],
        }),
      ],
    },
    {
      id: 'de8',
      date: '2024-10-03',
      title: 'Oktoberfest',
      stops: [
        stop({ id: 'de8a', title: 'Heilig-Geist-Kirche', kind: 'place', location: P.heiligGeist, startTime: '10:00', tags: ['history'], photos: [photo('heilig-geist')] }),
        stop({
          id: 'de8b',
          review: { stars: 5, verdict: 'must', note: 'Get to the tents early, especially on a holiday weekend.' },
          title: 'Oktoberfest at the Theresienwiese',
          kind: 'place',
          location: P.wiesn,
          startTime: '12:00',
          tags: ['nightlife', 'culinary'],
          notes: 'Paulaner, Löwenbräu and the Münchner Stubn. Oct 3 is a German public holiday, so expect crowds.',
          photos: [photo('wiesn-loewenbraeu'), photo('wiesn-paulaner'), photo('wiesn-muenchner-stubn')],
        }),
      ],
    },
    {
      id: 'de9',
      date: '2024-10-04',
      title: 'Back to Frankfurt',
      stops: [
        stop({
          id: 'de9a',
          title: 'Train Munich to Frankfurt',
          kind: 'transit',
          location: P.frankfurtHbf,
          startTime: '10:00',
          notes: 'About 4 hours; arrive mid-afternoon.',
          booking: eur('DB4', 'Sample Deutsche Bahn ticket', 80, 'https://www.bahn.com/'),
        }),
        stop({ id: 'de9b', title: 'Evening with friends in Frankfurt', kind: 'place', location: P.roemer, startTime: '18:00', tags: ['nightlife'] }),
      ],
    },
    {
      id: 'de10',
      date: '2024-10-05',
      title: 'Game day',
      stops: [
        stop({ id: 'de10a', title: 'Brunch with friends', kind: 'food', location: P.roemer, startTime: '11:00', tags: ['culinary'] }),
        stop({
          id: 'de10b',
          review: { stars: 5, verdict: 'must', note: 'Check the fixture date before you book.' },
          title: 'Eintracht Frankfurt vs Bayern München',
          kind: 'excursion',
          location: P.stadium,
          startTime: '20:00',
          tags: ['nightlife'],
          notes: 'Bundesliga at the Frankfurt stadium. Check the fixture date: kickoffs are set a few weeks ahead.',
          booking: eur('SGE1', 'Sample match ticket', 75),
        }),
      ],
    },
    {
      id: 'de11',
      date: '2024-10-06',
      title: 'Fly home',
      stops: [
        stop({ id: 'de11a', title: 'Flight Frankfurt (FRA) to Newark (EWR)', kind: 'flight', location: P.fra, startTime: '11:10', notes: 'Lands 1:35 PM.' }),
      ],
    },
  ],
  votes: [],
  expenses: [],
};

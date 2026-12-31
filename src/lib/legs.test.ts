import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findAirport, nearestAirport, searchAirports } from './flights.ts';
import { addHomeTravel, homeTravelSummary } from './home-travel.ts';
import { fitDays, legDaysLabel, legOfDay, legRanges, moveItem, splitDays } from './legs.ts';
import { privateDoc, publicDoc, forkTrip, fromRow } from './trip-ops.ts';
import type { Day, Stop, Trip } from './types.ts';
import { applyRainSwap, rainPlans } from './weather-advice.ts';
import { historyRanges, typicalWeather, yearsBefore } from './typical-weather.ts';

test('days split evenly across legs, earlier legs first', () => {
  assert.deepEqual(splitDays(7, 2), [4, 3]);
  assert.deepEqual(splitDays(2, 3), [1, 1, 1]);
  assert.deepEqual(legRanges([3, 4]), [
    { first: 1, last: 3 },
    { first: 4, last: 7 },
  ]);
  assert.equal(legOfDay([3, 4], 2), 0);
  assert.equal(legOfDay([3, 4], 3), 1);
  assert.equal(legDaysLabel({ first: 4, last: 7 }), 'Days 4–7');
  assert.equal(legDaysLabel({ first: 2, last: 2 }), 'Day 2');
});

test('legs keep their proportions when the trip length changes', () => {
  assert.deepEqual(fitDays([3, 4], 14), [6, 8]);
  assert.deepEqual(fitDays([6, 8], 7), [3, 4]);
  const shrunk = fitDays([5, 1, 1], 4);
  assert.equal(shrunk.reduce((a, b) => a + b, 0), 4);
  assert.ok(shrunk.every((d) => d >= 1));
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
});

test('airport search by code or city, and nearest airport', () => {
  assert.equal(searchAirports('jfk')[0].code, 'JFK');
  assert.ok(searchAirports('lisb').some((a) => a.code === 'LIS'));
  assert.deepEqual(searchAirports('l'), []);
  assert.equal(nearestAirport({ lat: 38.71, lng: -9.14 }).code, 'LIS');
});

const stop = (id: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title: id,
  kind: 'place',
  location: { lat: 38.7, lng: -9.1 },
  tags: ['museums'],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...extra,
});

test('flights from and back home bookend the trip, but not for nearby homes', () => {
  const days: Day[] = [
    { id: 'd1', date: '2027-03-01', stops: [stop('a'), stop('b'), stop('c')] },
    { id: 'd2', date: '2027-03-02', stops: [stop('d'), stop('e'), stop('f')] },
  ];
  const home = { from: findAirport('JFK')!, to: findAirport('BOS')! };
  const out = addHomeTravel(days, home, { lat: 38.72, lng: -9.14 }, { lat: 37.02, lng: -7.93 });
  assert.equal(out[0].stops[0].title, 'Fly New York (JFK) to Lisbon (LIS)');
  assert.equal(out[0].stops.length, 3, 'travel day is lighter');
  const back = out[1].stops[out[1].stops.length - 1];
  assert.equal(back.flight?.from, 'FAO');
  assert.equal(back.flight?.to, 'BOS');
  assert.equal(homeTravelSummary(out), '✈️ JFK → LIS on day 1, FAO → BOS on day 2');
  const local = addHomeTravel(days, { from: findAirport('LIS')!, to: findAirport('LIS')! }, { lat: 38.72, lng: -9.14 }, { lat: 38.72, lng: -9.14 });
  assert.equal(local[0].stops.some((s) => s.homeTravel), false);
});

const trip = (days: Day[]): Trip => ({
  id: 't1',
  title: 'T',
  destination: 'Lisbon',
  country: 'Portugal',
  coverEmoji: '🗺️',
  startDate: days[0].date,
  endDate: days[days.length - 1].date,
  visibility: 'public',
  authorId: 'me',
  members: [{ userId: 'me', role: 'owner' }],
  days,
  votes: [],
  expenses: [],
});

test('home flights stay out of the public trip and forks, but members get them back', () => {
  const flight = stop('home', { kind: 'flight', homeTravel: true, flight: { from: 'JFK', to: 'LIS' } });
  const t = trip([{ id: 'd1', date: '2027-03-01', stops: [flight, stop('a')] }]);
  const pub = publicDoc(t);
  assert.equal(JSON.stringify(pub).includes('JFK'), false);
  const row = { id: 't1', author_id: 'me', visibility: 'public' as const, published_at: null, forked_from_id: null, doc: pub, version: 1 };
  const member = fromRow({ ...row, trip_members: [{ user_id: 'me', role: 'owner' }], trip_private: { doc: privateDoc(t) } });
  assert.deepEqual(member.days[0].stops.map((s) => s.id), ['home', 'a']);
  const outsider = fromRow({ ...row, trip_private: null });
  assert.deepEqual(outsider.days[0].stops.map((s) => s.id), ['a']);
  const fork = forkTrip(t, 't2', 'friend');
  assert.equal(fork.days[0].stops.some((s) => s.homeTravel), false);
});

test('rainy outdoor stops get a nearby indoor stand-in', () => {
  const hike = stop('hike', { tags: ['outdoors'], placeId: 'p-hike' });
  const days: Day[] = [{ id: 'd1', date: '2027-03-01', stops: [hike, stop('lunch', { kind: 'food', tags: ['culinary'] })] }];
  const options = [
    { id: 'o1', title: 'Far museum', kind: 'place' as const, location: { lat: 40, lng: -9 }, tags: ['museums' as const] },
    { id: 'o2', title: 'Tile museum', kind: 'place' as const, location: { lat: 38.71, lng: -9.11 }, tags: ['museums' as const], placeId: 'p-tile' },
    { id: 'o3', title: 'Park', kind: 'place' as const, location: { lat: 38.7, lng: -9.1 }, tags: ['outdoors' as const] },
  ];
  const plans = rainPlans(days, [{ date: '2027-03-01', rainChance: 80, sky: 'rain', source: 'typical' }], options);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].swaps.length, 1);
  assert.equal(plans[0].swaps[0].alt.title, 'Tile museum');
  const swapped = applyRainSwap(days, 'd1', 'hike', plans[0].swaps[0].alt);
  assert.equal(swapped[0].stops[0].title, 'Tile museum');
  assert.deepEqual(rainPlans(days, [{ date: '2027-03-01', rainChance: 20, sky: 'clear' }], options), []);
});

test('typical weather comes from the same dates in past years', () => {
  assert.equal(yearsBefore('2028-02-29', 1), '2027-02-28');
  const ranges = historyRanges(['2027-06-10', '2027-06-12'], '2026-12-31');
  assert.equal(ranges.length, 5);
  assert.deepEqual(ranges[0], { yearsBack: 1, start: '2026-06-07', end: '2026-06-15' });
  // Dates whose window hasn't passed yet this year start a year further back.
  assert.equal(historyRanges(['2027-12-30'], '2026-12-31')[0].yearsBack, 2);
  const days = (y: number, wet: boolean) =>
    Array.from({ length: 7 }, (_, i) => ({ date: `${y}-06-${String(7 + i).padStart(2, '0')}`, highC: 25, rainMm: wet ? 5 : 0 }));
  const t = typicalWeather(['2027-06-10'], [
    { yearsBack: 1, days: days(2026, true) },
    { yearsBack: 2, days: days(2025, false) },
  ]);
  assert.deepEqual(t, [{ date: '2027-06-10', highC: 25, rainChance: 50 }]);
});

test('proposals follow the legs in order, with flights there and back', async () => {
  const { proposeItineraries } = await import('./propose.ts');
  const sq = (lat: number, lng: number) => [
    { lat: lat - 0.2, lng: lng - 0.2 },
    { lat: lat - 0.2, lng: lng + 0.2 },
    { lat: lat + 0.2, lng: lng + 0.2 },
    { lat: lat + 0.2, lng: lng - 0.2 },
  ];
  const lisbon = { lat: 38.72, lng: -9.14 };
  const faro = { lat: 37.02, lng: -7.93 };
  const cand = (id: string, at: { lat: number; lng: number }, leg: number) => ({
    id,
    title: id,
    location: at,
    tags: ['history' as const],
    rating: 4.5,
    kind: 'place' as const,
    leg,
  });
  const places = [
    ...Array.from({ length: 6 }, (_, i) => cand(`lis-${i}`, lisbon, 0)),
    ...Array.from({ length: 6 }, (_, i) => cand(`far-${i}`, faro, 1)),
  ];
  const out = proposeItineraries({
    areas: [
      { id: 'a1', name: 'Lisbon', points: sq(lisbon.lat, lisbon.lng) },
      { id: 'a2', name: 'Algarve', points: sq(faro.lat, faro.lng) },
    ],
    startDate: '2027-03-01',
    dayCount: 4,
    legs: [
      { name: 'Lisbon', days: 2, center: lisbon },
      { name: 'Algarve', days: 2, center: faro },
    ],
    home: { from: findAirport('JFK')!, to: findAirport('JFK')! },
    interests: [],
    publishedTrips: [],
    forkCounts: {},
    recentForks: {},
    places,
    excursions: [],
    areaLabel: 'across 2 areas',
    destination: 'Portugal',
    country: 'Portugal',
  });
  const top = out.find((p) => p.source === 'top-rated')!;
  assert.deepEqual(top.legs, [
    { name: 'Lisbon', first: 1, last: 2 },
    { name: 'Algarve', first: 3, last: 4 },
  ]);
  const ground = (d: Day) => d.stops.filter((s) => !s.homeTravel).map((s) => s.title.slice(0, 3));
  assert.ok(ground(top.days[1]).every((t) => t === 'lis'));
  assert.ok(ground(top.days[2]).every((t) => t === 'far'));
  assert.equal(top.days[0].stops[0].flight?.to, 'LIS');
  assert.equal(top.days[3].stops.at(-1)?.flight?.from, 'FAO');
});

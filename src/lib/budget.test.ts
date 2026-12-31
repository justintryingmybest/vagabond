import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bandFit, estimateFor, estimatePlan, perDayLabel, readBudget, tierOfDay } from './budget.ts';
import { type Candidate, proposeItineraries } from './propose.ts';
import type { Day, Stop } from './types.ts';

const stop = (id: string, kind: Stop['kind'], cost?: Stop['cost']): Stop => ({
  id,
  title: id,
  kind,
  location: { lat: 1, lng: 1 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...(cost ? { cost } : {}),
});

test('budget bands and fit', () => {
  assert.equal(tierOfDay(80_00), 1);
  assert.equal(tierOfDay(180_00), 2);
  assert.equal(tierOfDay(400_00), 3);
  assert.equal(bandFit(2, 2), 1);
  assert.equal(bandFit(3, 1), 0);
  assert.equal(bandFit(undefined, 1), 1, 'no price fits anything');
  assert.equal(bandFit(4, 3), 1, '$$$$ counts as $$$');
  assert.equal(readBudget('3'), 3);
  assert.equal(readBudget('7'), null);
  assert.equal(readBudget(null), null);
});

test('estimates come from price levels only for food and sights', () => {
  assert.deepEqual(estimateFor('food', 2), { lowCents: 25_00, highCents: 45_00, currency: 'USD', per: 'person' });
  assert.equal(estimateFor('food'), undefined);
  assert.equal(estimateFor('excursion', 2), undefined);
});

test('plan estimate: stops, stay split for two, getting around; flights left out', () => {
  const days: Day[] = [
    {
      id: 'd1',
      date: '2027-03-01',
      stops: [
        stop('lunch', 'food', { lowCents: 20_00, highCents: 30_00, currency: 'USD', per: 'person' }),
        stop('flight', 'flight', { lowCents: 900_00, currency: 'USD', per: 'person' }),
      ],
    },
    { id: 'd2', date: '2027-03-02', stops: [stop('tour', 'excursion', { lowCents: 87_00, currency: 'EUR', per: 'person' })] },
  ];
  const e = estimatePlan(days, 200_00);
  // (20 + 100 + one night 200/2) / 2 days + 10 = 120; (30 + 100 + 100) / 2 + 20 = 135
  assert.deepEqual(e.perDay, { lowCents: 120_00, highCents: 135_00 });
  assert.equal(e.tier, 2);
  assert.equal(perDayLabel(e), '$120–140 a day each');
});

const square = [
  { lat: 0, lng: 0 },
  { lat: 0, lng: 10 },
  { lat: 10, lng: 10 },
  { lat: 10, lng: 0 },
];

const place = (id: string, priceLevel: 1 | 2 | 3 | 4, rating: number): Candidate => ({
  id,
  title: id,
  location: { lat: 5, lng: 5 },
  tags: ['culinary'],
  rating,
  kind: 'food',
  priceLevel,
});

const tour = (id: string, priceCents: number): Candidate => ({
  id,
  title: id,
  location: { lat: 5, lng: 5 },
  tags: ['outdoors'],
  rating: 4.5,
  kind: 'excursion',
  priceCents,
  currency: 'USD',
  bookingUrl: 'https://example.com',
  provider: 'Sample',
});

const lodging = [
  { id: 'lux', name: 'Lux', type: 'hotel' as const, location: { lat: 5, lng: 5 }, rating: 4.8, nightlyCents: 400_00, bookingUrl: 'https://x', provider: 'X', reason: 'Highest rated nearby' },
  { id: 'cheap', name: 'Cheap', type: 'hotel' as const, location: { lat: 5, lng: 5 }, rating: 4.1, nightlyCents: 70_00, bookingUrl: 'https://x', provider: 'X', reason: 'Highest rated nearby' },
];

function propose(budget: 1 | 2 | 3) {
  return proposeItineraries({
    areas: [{ id: 'a', name: 'A', points: square }],
    startDate: '2027-03-01',
    dayCount: 2,
    interests: ['culinary'],
    budget,
    publishedTrips: [],
    forkCounts: {},
    recentForks: {},
    places: [place('fancy', 4, 4.9), place('fancy2', 3, 4.8), place('mid', 2, 4.5), place('cheap', 1, 4.2), place('cheap2', 1, 4.0), place('cheap3', 1, 3.9), place('mid2', 2, 4.4), place('mid3', 2, 4.3)],
    excursions: [tour('yacht', 300_00), tour('walk', 20_00)],
    lodging,
    areaLabel: 'in A',
    destination: 'A',
    country: '',
  });
}

test('a $ budget picks cheaper places, tours and stays, and says so', () => {
  const props = propose(1);
  const top = props.find((p) => p.id === 'top-rated')!;
  const titles = top.days.flatMap((d) => d.stops).map((s) => s.title);
  assert.ok(titles.includes('cheap') && !titles.includes('fancy'), titles.join());
  assert.equal(top.stay?.id, 'cheap');
  assert.match(top.stay!.reason, /In your \$ range/);
  const tours = props.find((p) => p.id === 'excursions')!;
  assert.equal(tours.days[0].stops[0].title, 'walk');
  for (const p of props) assert.ok(p.fit && p.fit.reasons.length > 0);
  assert.match(top.fit!.reasons[0], /^Fits \$: about \$\d+/);
  // Generated stops carry a public estimate.
  assert.ok(top.days[0].stops.every((s) => s.cost));
});

test('a $$$ budget picks pricier places and ranks plans by fit', () => {
  const props = propose(3);
  const top = props.find((p) => p.id === 'top-rated')!;
  assert.ok(top.days.flatMap((d) => d.stops).some((s) => s.title === 'fancy'));
  assert.equal(top.stay?.id, 'lux');
  const scores = props.map((p) => p.fit!.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
});

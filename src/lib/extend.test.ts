import assert from 'node:assert/strict';
import { test } from 'node:test';

import { extend, extendAfter, lengthCap, type ExtendCandidate } from './extend.ts';
import { forkTrip } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const MUNICH = { lat: 48.137, lng: 11.575 };
const FRANKFURT = { lat: 50.11, lng: 8.68 };
const FUSSEN = { lat: 47.557, lng: 10.75 };

const stop = (id: string, title: string, at: { lat: number; lng: number }, extra: Partial<Stop> = {}): Stop => ({
  id,
  title,
  kind: 'place',
  location: at,
  tags: ['history'],
  skippedBy: [],
  booking: { status: 'not_needed' },
  ...extra,
});

const trip: Trip = {
  id: 't',
  title: 'Germany',
  destination: 'Germany',
  country: 'Germany',
  coverEmoji: '🏰',
  startDate: '2027-09-26',
  endDate: '2027-09-30',
  visibility: 'public',
  authorId: 'a',
  members: [],
  votes: [],
  expenses: [],
  days: [
    { id: 'd1', date: '2027-09-26', stops: [stop('s1', 'Flight to Frankfurt', FRANKFURT, { kind: 'flight' })] },
    { id: 'd2', date: '2027-09-27', stops: [stop('s2', 'Marienplatz and the New Town Hall', MUNICH)] },
    { id: 'd3', date: '2027-09-28', stops: [stop('s3', 'Neuschwanstein Castle', FUSSEN)] },
    { id: 'd4', date: '2027-09-29', stops: [stop('s4', 'Oktoberfest', { lat: 48.131, lng: 11.549 })] },
    { id: 'd5', date: '2027-09-30', stops: [stop('s5', 'Flight home', FRANKFURT, { kind: 'flight' })] },
  ],
};

const near = (at: { lat: number; lng: number }) => Math.abs(at.lat - MUNICH.lat) < 0.2 && Math.abs(at.lng - MUNICH.lng) < 0.2;
const guide = (at: { lat: number; lng: number }) => (near(at) ? 'Munich' : undefined);

const c = (id: string, name: string, category: ExtendCandidate['category'], tags: ExtendCandidate['tags'], rating = 4.5, at = { lat: 48.14, lng: 11.58 }): ExtendCandidate => ({
  id: `sample:munich:${id}`,
  name,
  category,
  location: at,
  tags,
  rating,
});

const candidates = [
  c('marienplatz', 'Marienplatz and the Glockenspiel', 'sight', ['history'], 4.8, MUNICH),
  c('neuschwanstein-tour', 'Neuschwanstein and Linderhof day tour', 'tour', ['history'], 4.9),
  c('museum', 'Deutsches Museum', 'museum', ['museums', 'history'], 4.7),
  c('park', 'English Garden', 'park', ['outdoors'], 4.8),
  c('krug', 'Zum Goldenen Krug', 'restaurant', ['culinary'], 4.6),
  c('cafe', 'Café Kaiserin', 'cafe', ['culinary'], 4.5),
  c('bar', 'Bar Lindwurm', 'bar', ['nightlife'], 4.4),
];

test('length cap is two weeks, or three days past a longer trip', () => {
  assert.equal(lengthCap(5), 14);
  assert.equal(lengthCap(12), 15);
  assert.equal(lengthCap(14), 17);
});

test('extra days go after the last day in the place with suggestions, never after the trip home', () => {
  assert.deepEqual(extendAfter(trip, guide)?.dayId, 'd4');
  assert.equal(extendAfter(trip, guide)?.place, 'Munich');
  // No guide anywhere: the day before the last.
  assert.equal(extendAfter(trip, () => undefined)?.dayId, 'd4');
  assert.equal(extendAfter(trip, () => undefined)?.place, undefined);
});

test('suggestions skip places already on the trip, are marked, and run out into open days', () => {
  const plan = extend(trip, { extra: 3, afterDayId: 'd4', candidates });
  assert.equal(plan.days.length, 3);
  const titles = plan.days.flatMap((x) => x.day.stops.map((s) => s.title));
  assert.ok(!titles.includes('Marienplatz and the Glockenspiel'), 'same place by location');
  assert.ok(!titles.includes('Neuschwanstein and Linderhof day tour'), 'same place by name');
  assert.ok(plan.days.flatMap((x) => x.day.stops).every((s) => s.suggested && !s.review && !s.originReview));
  // History first: the museum leads day 1; the park day 2; nothing left to do for day 3.
  assert.equal(plan.days[0].day.stops[0].title, 'Deutsches Museum');
  assert.equal(plan.days[1].day.stops[0].title, 'English Garden');
  assert.equal(plan.days[2].day.stops.length, 0);
  assert.equal(plan.days[2].day.title, 'Open day');
  assert.equal(plan.filled, 2);
  // Never the same place twice.
  assert.equal(new Set(titles).size, titles.length);
});

test('with no places, every extra day is open', () => {
  const plan = extend(trip, { extra: 2, afterDayId: 'd4', candidates: [] });
  assert.equal(plan.filled, 0);
  assert.ok(plan.days.every((x) => x.day.stops.length === 0));
});

test('a fork with added days runs on from the start date and keeps the trip home last', () => {
  const plan = extend(trip, { extra: 2, afterDayId: 'd4', candidates });
  const copy = forkTrip(trip, 'c', 'me', { startDate: '2028-01-01', insertDays: plan.days, authorName: 'Justin' });
  assert.equal(copy.days.length, 7);
  assert.deepEqual(copy.days.map((d) => d.id), ['d1', 'd2', 'd3', 'd4', 'd-x-0', 'd-x-1', 'd5']);
  assert.deepEqual(copy.days.map((d) => d.date), ['2028-01-01', '2028-01-02', '2028-01-03', '2028-01-04', '2028-01-05', '2028-01-06', '2028-01-07']);
  assert.equal(copy.endDate, '2028-01-07');
  assert.equal(copy.days[6].stops[0].title, 'Flight home');
  assert.ok(copy.days[4].stops.every((s) => s.suggested && !s.originReview));
});

test('added days keep a fixed event on its date', () => {
  const t: Trip = {
    ...trip,
    anchor: { id: 'ev', kind: 'sports', title: 'Match', date: '2027-09-28', location: FUSSEN },
    days: trip.days.map((d) => (d.id === 'd3' ? { ...d, stops: [{ ...d.stops[0], anchorId: 'ev' }] } : d)),
  };
  const plan = extend(t, { extra: 2, afterDayId: 'd2', candidates });
  const copy = forkTrip(t, 'c', 'me', { anchorDate: '2028-05-10', insertDays: plan.days });
  const ev = copy.days.find((d) => d.stops.some((s) => s.anchorId === 'ev'))!;
  assert.equal(ev.date, '2028-05-10');
  assert.equal(copy.anchor?.date, '2028-05-10');
  // Two days added before the event: the trip starts two days earlier than it would have.
  assert.equal(copy.startDate, '2028-05-06');
  assert.equal(copy.days.length, 7);
});

test('an added day whose host day was skipped follows the nearest earlier kept day', () => {
  const plan = extend(trip, { extra: 1, afterDayId: 'd4', candidates });
  const copy = forkTrip(trip, 'c', 'me', { dropDayIds: ['d4'], insertDays: plan.days });
  assert.deepEqual(copy.days.map((d) => d.id), ['d1', 'd2', 'd3', 'd-x-0', 'd5']);
});

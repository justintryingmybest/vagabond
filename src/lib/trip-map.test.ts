import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DAY_COLORS, dayOfStop, mapDays } from './trip-map.ts';
import type { Stop, Trip } from './types.ts';

const stop = (id: string, kind: Stop['kind'] = 'place'): Stop => ({
  id,
  title: id,
  kind,
  location: { lat: 1, lng: 1 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
});

const trip = (days: Stop[][]): Trip =>
  ({
    id: 't',
    title: 'T',
    destination: 'X',
    country: 'X',
    coverEmoji: '',
    startDate: '2026-06-01',
    endDate: '2026-06-03',
    visibility: 'private',
    authorId: 'a',
    members: [{ userId: 'a', role: 'owner' }],
    days: days.map((stops, i) => ({ id: `d${i}`, date: `2026-06-0${i + 1}`, stops })),
    votes: [],
    expenses: [],
  }) as unknown as Trip;

test('flights stay off the map but stop numbers match the list', () => {
  const days = mapDays(trip([[stop('fly', 'flight'), stop('a'), stop('b')]]));
  assert.deepEqual(days[0].stops.map((s) => [s.stop.id, s.n]), [['a', 2], ['b', 3]]);
});

test('a flight-only day shows nothing, unless the whole trip is flights', () => {
  assert.deepEqual(mapDays(trip([[stop('a')], [stop('home', 'flight')]]))[1].stops, []);
  assert.deepEqual(mapDays(trip([[stop('out', 'flight')], [stop('home', 'flight')]]))[1].stops.map((s) => s.stop.id), ['home']);
});

test('each day gets its own color, repeating after the palette runs out', () => {
  const days = mapDays(trip(Array.from({ length: DAY_COLORS.length + 1 }, (_, i) => [stop(`s${i}`)])));
  assert.equal(days[0].color, DAY_COLORS[0]);
  assert.equal(days[1].color, DAY_COLORS[1]);
  assert.equal(days[DAY_COLORS.length].color, DAY_COLORS[0]);
});

test('finds the day a stop is on', () => {
  const t = trip([[stop('a')], [stop('b')]]);
  assert.equal(dayOfStop(t, 'b'), 'd1');
  assert.equal(dayOfStop(t, 'zz'), undefined);
});

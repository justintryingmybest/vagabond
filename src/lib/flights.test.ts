import assert from 'node:assert/strict';
import { test } from 'node:test';

import { croatiaTrip } from '../data/examples/croatia.ts';
import { checkFlight, findAirport, flightJourneys, flightStop, tripCenter } from './flights.ts';
import { forkTrip } from './trip-ops.ts';

test('connecting legs count as one journey', () => {
  const j = flightJourneys(croatiaTrip);
  assert.deepEqual(j.map((x) => x.stopIds), [['hr1a', 'hr2a'], ['hr4b'], ['hr12a']]);
  assert.deepEqual([j[0].from, j[0].to], ['EWR', 'BEG']);
  assert.deepEqual([j[1].from, j[1].to], ['BEG', 'SPU']);
});

test('airport lookup ignores case and spaces', () => {
  assert.equal(findAirport(' spu')?.city, 'Split');
  assert.equal(findAirport('XQZ'), undefined);
});

test('checks the flight before it is saved', () => {
  assert.match(checkFlight({ from: 'OR', to: 'SPU' })!, /3-letter/);
  assert.match(checkFlight({ from: 'ORD', to: 'ord' })!, /same/);
  assert.match(checkFlight({ from: 'ORD', to: 'SPU', departTime: '25:00' })!, /HH:MM/);
  assert.match(checkFlight({ from: 'ORD', to: 'SPU', url: 'javascript:alert(1)' })!, /https/);
  assert.equal(checkFlight({ from: 'ORD', to: 'SPU', departTime: '9:05', url: 'https://united.com/x' }), null);
});

test('an inbound flight is pinned at the arrival airport, a flight home at departure', () => {
  const c = tripCenter(croatiaTrip);
  const fallback = { lat: 0, lng: 0 };
  const inbound = flightStop({ from: 'ORD', to: 'SPU', departTime: '17:30', arriveTime: '10:40', flightNumber: 'ua 123' }, 'x', 'me', c, fallback);
  assert.equal(inbound.title, 'Flight Chicago (ORD) to Split (SPU)');
  assert.deepEqual(inbound.location, findAirport('SPU')!.location);
  assert.equal(inbound.notes, 'Flight UA 123. Lands 10:40 AM the next day.');
  assert.equal(inbound.booking.status, 'to_book');
  assert.deepEqual(inbound.flight, { from: 'ORD', to: 'SPU', number: 'UA 123', arriveTime: '10:40', arrivesNextDay: true });
  const home = flightStop({ from: 'DBV', to: 'ORD', confirmationCode: 'ABC123' }, 'y', 'me', c, fallback);
  assert.deepEqual(home.location, findAirport('DBV')!.location);
  assert.equal(home.booking.status, 'booked');
  assert.equal(home.booking.confirmationCode, 'ABC123');
  // An unknown island strip with a far-away home airport falls back.
  const odd = flightStop({ from: 'ORD', to: 'XQZ' }, 'z', 'me', c, fallback);
  assert.deepEqual(odd.location, fallback);
  assert.equal(odd.title, 'Flight Chicago (ORD) to XQZ');
});

test('forking Croatia from Chicago: skip the wedding, fly straight into Split', () => {
  const c = tripCenter(croatiaTrip);
  const mine = flightStop({ from: 'ORD', to: 'SPU', departTime: '09:00' }, 'my-in', 'me', c, { lat: 0, lng: 0 });
  const home = flightStop({ from: 'DBV', to: 'ORD', departTime: '11:00' }, 'my-home', 'me', c, { lat: 0, lng: 0 });
  const f = forkTrip(croatiaTrip, 'new', 'me', {
    startDate: '2027-06-01',
    dropDayIds: ['hr1', 'hr2', 'hr3'],
    dropStopIds: ['hr4a'],
    addStops: [
      { dayId: 'hr4', stop: mine, replaces: ['hr4b'] },
      { dayId: 'hr12', stop: home, replaces: ['hr12a'] },
    ],
  });
  assert.equal(f.days[0].date, '2027-06-01');
  assert.deepEqual(f.days[0].stops.map((s) => s.id), ['my-in', 'hr4c']);
  assert.ok(f.days.at(-1)!.stops.some((s) => s.id === 'my-home'));
  const flights = f.days.flatMap((d) => d.stops).filter((s) => s.kind === 'flight');
  assert.deepEqual(flights.map((s) => s.id), ['my-in', 'my-home']);
  // The author's sample tickets don't come along; yours keeps its status.
  assert.equal(flights[0].booking.ownerId, 'me');
});

test('an added flight lands by start time, and moves on if its day is skipped', () => {
  const extra = flightStop({ from: 'SPU', to: 'DBV', departTime: '12:00' }, 'add', 'me', tripCenter(croatiaTrip), { lat: 0, lng: 0 });
  const f = forkTrip(croatiaTrip, 'n', 'me', { addStops: [{ dayId: 'hr4', stop: extra }] });
  assert.deepEqual(f.days.find((d) => d.id === 'hr4')!.stops.map((s) => s.id), ['hr4a', 'add', 'hr4b', 'hr4c']);
  const g = forkTrip(croatiaTrip, 'n', 'me', { dropDayIds: ['hr4'], addStops: [{ dayId: 'hr4', stop: extra }] });
  assert.equal(g.days.find((d) => d.id === 'hr5')!.stops.some((s) => s.id === 'add'), true);
});

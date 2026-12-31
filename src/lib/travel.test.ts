import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayTravelCost, minutesInNotes, setTravelMode, tripLegs } from './travel.ts';
import type { Stop, Trip } from './types.ts';

const stop = (s: Partial<Stop> & Pick<Stop, 'id' | 'title' | 'kind' | 'location'>): Stop => ({
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...s,
});

const trip = (days: Stop[][], members = ['a', 'b']): Trip => ({
  id: 't',
  title: 'T',
  destination: 'X',
  country: 'X',
  coverEmoji: '',
  startDate: '2026-06-01',
  endDate: '2026-06-03',
  visibility: 'private',
  authorId: 'a',
  members: members.map((userId) => ({ userId, role: 'owner' as const })),
  days: days.map((stops, i) => ({ id: `d${i}`, date: `2026-06-0${i + 1}`, stops })),
  votes: [],
  expenses: [],
});

// Split old town and nearby spots.
const palace = { lat: 43.5081, lng: 16.4402 };
const nearby = { lat: 43.5095, lng: 16.4385 }; // ~200 m
const marjan = { lat: 43.5085, lng: 16.395 }; // ~3.7 km
const hvar = { lat: 43.1722, lng: 16.4419 };

test('short hops are walks, longer ones transit with a taxi option', () => {
  const [legs] = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace, startTime: '10:00' }),
        stop({ id: '2', title: 'Lunch', kind: 'food', location: nearby, startTime: '12:00' }),
        stop({ id: '3', title: 'Marjan hill', kind: 'place', location: marjan, startTime: '14:00' }),
      ],
    ]),
  );
  assert.equal(legs.length, 2);
  assert.equal(legs[0].mode, 'walk');
  assert.equal(legs[0].cost, undefined);
  assert.equal(legs[1].mode, 'transit');
  assert.equal(legs[1].alt?.mode, 'taxi');
  assert.ok(legs[1].cost && legs[1].cost.per === 'person');
});

test('a traveler pick wins over the guess', () => {
  const t = setTravelMode(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace }),
        stop({ id: '2', title: 'Marjan hill', kind: 'place', location: marjan }),
      ],
    ]),
    '2',
    'taxi',
  );
  const [legs] = tripLegs(t);
  assert.equal(legs[0].mode, 'taxi');
  assert.equal(legs[0].picked, true);
  assert.equal(legs[0].cost?.per, 'group');
  assert.equal(tripLegs(setTravelMode(t, '2', undefined))[0][0].picked, false);
});

test('a ferry stop is a journey: no cost, be at the port, time from notes', () => {
  const [legs] = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace, startTime: '08:00' }),
        stop({ id: '2', title: 'Ferry Split to Hvar', kind: 'transit', location: hvar, startTime: '11:00', notes: 'About 1.5 hours.' }),
      ],
    ]),
  );
  assert.equal(legs[0].type, 'journey');
  assert.equal(legs[0].mode, 'ferry');
  assert.equal(legs[0].cost, undefined);
  assert.equal(legs[0].minutes, 90);
  assert.equal(legs[0].minutesFrom, 'traveler');
  assert.ok(legs[0].needs.some((n) => n.includes('port by 10:30 AM')));
});

test('a rental car makes the rest of the legs drives until it goes back', () => {
  const legs = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Pick up the rental car', kind: 'transit', location: palace }),
        stop({ id: '2', title: 'Marjan hill', kind: 'place', location: marjan }),
        stop({ id: '3', title: 'Return the car', kind: 'transit', location: palace }),
        stop({ id: '4', title: 'Marjan again', kind: 'place', location: marjan }),
      ],
    ]),
  )[0];
  assert.equal(legs[0].mode, 'drive');
  assert.equal(legs[1].mode, 'drive');
  assert.equal(legs[2].mode, 'transit');
});

test('warns when there is not enough time between stops', () => {
  const [legs] = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace, startTime: '10:00' }),
        stop({ id: '2', title: 'Far lunch', kind: 'food', location: { lat: 43.6, lng: 16.6 }, startTime: '10:20' }),
      ],
    ]),
  );
  assert.match(legs[0].warning ?? '', /Not enough time|Tight/);
});

test('leg to a flight goes to the departure airport and says when to be there', () => {
  const [legs] = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace, startTime: '09:00' }),
        stop({ id: '2', title: 'Flight Split (SPU) to Zagreb (ZAG)', kind: 'flight', location: palace, startTime: '15:00' }),
      ],
    ]),
  );
  assert.equal(legs.length, 1);
  assert.ok(legs[0].km > 10);
  assert.ok(legs[0].needs.some((n) => n.includes('airport by 1:00 PM')));
  assert.ok(legs[0].leaveBy);
});

test('flight to flight has no leg; skipped stops are routed around', () => {
  const t = trip([
    [
      stop({ id: '1', title: 'Flight Newark (EWR) to Frankfurt (FRA)', kind: 'flight', location: palace }),
      stop({ id: '2', title: 'Land in Split (SPU)', kind: 'flight', location: palace }),
    ],
    [
      stop({ id: '3', title: 'Palace', kind: 'place', location: palace }),
      stop({ id: '4', title: 'Lunch', kind: 'food', location: nearby, skippedBy: ['b'] }),
      stop({ id: '5', title: 'Marjan hill', kind: 'place', location: marjan }),
    ],
  ]);
  assert.equal(tripLegs(t)[0].length, 0);
  const mine = tripLegs(t, 'b')[1];
  assert.equal(mine.length, 1);
  assert.equal(mine[0].fromId, '3');
});

test('day cost is per person, group costs split across travelers', () => {
  const t = setTravelMode(
    trip([
      [
        stop({ id: '1', title: 'Palace', kind: 'place', location: palace }),
        stop({ id: '2', title: 'Marjan hill', kind: 'place', location: marjan }),
      ],
    ]),
    '2',
    'taxi',
  );
  const one = dayTravelCost({ ...t, members: [{ userId: 'a', role: 'owner' }] }, 0)!;
  const two = dayTravelCost(t, 0)!;
  assert.equal(two.per, 'person');
  assert.ok(two.lowCents < one.lowCents);
});

test('reads times from notes', () => {
  assert.equal(minutesInNotes('About 2.5 hours from San Diego.'), 150);
  assert.equal(minutesInNotes('3 to 4 hours, into Gruž port.'), 210);
  assert.equal(minutesInNotes('about 45 min'), 45);
  assert.equal(minutesInNotes('Great views'), undefined);
});

test('sights on a guided day trip are covered, the evening out is not', () => {
  const [legs] = tripLegs(
    trip([
      [
        stop({ id: '1', title: 'Castles', kind: 'excursion', location: palace, startTime: '09:30', notes: 'Guided day trip.' }),
        stop({ id: '2', title: 'Second castle', kind: 'place', location: marjan, startTime: '13:00' }),
        stop({ id: '3', title: 'Bars', kind: 'place', location: nearby, startTime: '22:00', tags: ['nightlife'] }),
      ],
    ]),
  );
  assert.equal(legs[0].covered, true);
  assert.equal(legs[1].covered, undefined);
});

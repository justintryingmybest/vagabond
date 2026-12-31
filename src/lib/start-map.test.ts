import assert from 'node:assert/strict';
import { test } from 'node:test';

import { around, buildStartPins, densest, readLastView, searchDestinations } from './start-map.ts';

const lisbon = { id: 'lisbon', name: 'Lisbon', country: 'Portugal', center: [38.71, -9.14] as [number, number] };
const split = { lat: 43.51, lng: 16.44 };
const hvar = { lat: 43.17, lng: 16.44 };
const dubrovnik = { lat: 42.65, lng: 18.09 };
const belgrade = { lat: 44.79, lng: 20.45 };

test('a featured trip pins where it mostly happens and frames that region', () => {
  const [pin] = buildStartPins([{ tripId: 't', place: 'Croatia', title: 'Croatia trip', stops: [belgrade, split, hvar, dubrovnik] }], []);
  assert.notDeepEqual(pin.location, belgrade);
  assert.ok(!pin.view.includes(belgrade));
  assert.equal(pin.tripId, 't');
});

test('densest picks the busy spot', () => {
  assert.deepEqual(densest([belgrade, split, hvar]), split);
  assert.equal(densest([]), undefined);
});

test('search lists our pins first, then other cities, without repeats', () => {
  const pins = buildStartPins([], [lisbon]);
  const cities = [
    { code: 'LIS', city: 'Lisbon', location: { lat: 38.77, lng: -9.13 } },
    { code: 'LIL', city: 'Lille', location: { lat: 50.56, lng: 3.09 } },
  ];
  const r = searchDestinations('li', pins, cities);
  assert.deepEqual(r.map((x) => x.label), ['Lisbon', 'Lille']);
  assert.equal(r[0].id, 'sample-lisbon');
  assert.deepEqual(searchDestinations('l', pins, cities), []);
});

test('a stored view must be valid points', () => {
  assert.deepEqual(readLastView('[{"lat":1,"lng":2}]'), [{ lat: 1, lng: 2 }]);
  assert.equal(readLastView('[{"lat":100,"lng":2}]'), null);
  assert.equal(readLastView('{"lat":1}'), null);
  assert.equal(readLastView('nope'), null);
  assert.equal(readLastView(null), null);
});

test('around makes a box both ways', () => {
  const [a, b] = around({ lat: 0, lng: 0 }, 111);
  assert.ok(Math.abs(a.lat + 1) < 1e-9 && Math.abs(b.lng - 1) < 1e-9);
});

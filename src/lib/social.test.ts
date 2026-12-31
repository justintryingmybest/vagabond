import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanBio, feedFrom, isTravelerId, isTripId, readIdList, toggleId, travelerStats } from './social.ts';
import type { Trip } from './types.ts';

const U = '3f2b6a9e-1c4d-4e5f-8a7b-9c0d1e2f3a4b';

test('stored lists keep only well-formed ids, once each', () => {
  const raw = JSON.stringify(['u-justin', U, 'u-justin', '<script>', 42, 'u-', 'x'.repeat(80), null]);
  assert.deepEqual(readIdList(raw, isTravelerId), ['u-justin', U]);
  assert.deepEqual(readIdList(JSON.stringify(['t-croatia', U, 'javascript:alert(1)']), isTripId), ['t-croatia', U]);
  assert.deepEqual(readIdList('{"not":"a list"}', isTripId), []);
  assert.deepEqual(readIdList('not json', isTripId), []);
  assert.deepEqual(readIdList(null, isTripId), []);
});

test('stored lists are capped', () => {
  const many = Array.from({ length: 500 }, (_, i) => `t-trip-${i}`);
  assert.equal(readIdList(JSON.stringify(many), isTripId).length, 200);
});

test('toggling adds to the front or removes', () => {
  assert.deepEqual(toggleId(['a'], 'b'), ['b', 'a']);
  assert.deepEqual(toggleId(['a', 'b'], 'a'), ['b']);
});

test('bios become one short line of plain text', () => {
  assert.equal(cleanBio('  Hiker.\n\nEater of \u202epastries\u200b  '), 'Hiker. Eater of pastries');
  assert.equal(cleanBio('x'.repeat(300)).length, 160);
  assert.equal(cleanBio(undefined), '');
});

const trip = (id: string, over: Partial<Trip>): Trip => ({
  id,
  title: id,
  destination: id,
  country: 'Croatia',
  coverEmoji: '',
  startDate: '2025-06-01',
  endDate: '2025-06-03',
  visibility: 'public',
  publishedAt: '2025-07-01',
  authorId: 'u-a',
  members: [],
  days: [
    {
      id: 'd',
      date: '2025-06-01',
      stops: [
        { id: 's1', title: '', kind: 'place', location: { lat: 0, lng: 0 }, tags: ['outdoors', 'history'], booking: { status: 'not_needed' }, skippedBy: [] },
        { id: 's2', title: '', kind: 'food', location: { lat: 0, lng: 0 }, tags: ['outdoors'], booking: { status: 'not_needed' }, skippedBy: [] },
      ],
    },
  ],
  votes: [],
  expenses: [],
  ...over,
});

test('profile stats count only published trips', () => {
  const s = travelerStats([
    trip('a', {}),
    trip('b', { country: 'Germany' }),
    trip('c', { visibility: 'private', publishedAt: undefined, country: 'Japan' }),
  ]);
  assert.equal(s.trips, 2);
  assert.deepEqual(s.countries.sort(), ['Croatia', 'Germany']);
  assert.deepEqual(s.into, ['outdoors', 'history']);
});

test('the feed shows published trips by people you follow, newest first', () => {
  const trips = [
    trip('old', { publishedAt: '2025-01-01' }),
    trip('new', { publishedAt: '2026-01-01' }),
    trip('other', { authorId: 'u-b' }),
    trip('draft', { visibility: 'private', publishedAt: undefined }),
  ];
  assert.deepEqual(feedFrom(trips, ['u-a']).map((t) => t.id), ['new', 'old']);
  assert.deepEqual(feedFrom(trips, []), []);
});

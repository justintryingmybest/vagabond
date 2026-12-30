import assert from 'node:assert/strict';
import { test } from 'node:test';

import { castVote, forkTrip, fromRow, makeSlug, privateDoc, publicDoc, toggleSkip, uuid } from './trip-ops.ts';
import type { Trip } from './types.ts';

const trip: Trip = {
  id: 't1',
  title: 'Lisbon',
  destination: 'Lisbon',
  country: 'Portugal',
  coverEmoji: '🇵🇹',
  startDate: '2027-04-15',
  endDate: '2027-04-18',
  visibility: 'public',
  publishedAt: '2026-06-20',
  authorId: 'a',
  members: [
    { userId: 'a', role: 'owner' },
    { userId: 'b', role: 'editor' },
  ],
  days: [
    {
      id: 'd1',
      date: '2027-04-15',
      stops: [
        {
          id: 's1',
          title: 'Tram 28',
          kind: 'place',
          location: { lat: 38.7, lng: -9.1 },
          tags: [],
          booking: { status: 'booked', paidById: 'a', confirmationCode: 'X1', url: 'https://x' },
          skippedBy: ['b'],
        },
      ],
    },
  ],
  votes: [{ id: 'v1', question: 'Dinner?', createdById: 'a', closed: false, options: [{ id: 'o1', label: 'A', voterIds: [] }, { id: 'o2', label: 'B', voterIds: ['a'] }] }],
  expenses: [],
};

test('edits re-applied on a friend’s newer copy keep both changes', () => {
  // Friend b votes first; then a's skip is re-applied to b's version.
  const friendSaved = castVote(trip, 'v1', 'o1', 'b');
  const merged = toggleSkip(friendSaved, 's1', 'a');
  assert.deepEqual(merged.votes[0].options[0].voterIds, ['b']);
  assert.deepEqual(merged.days[0].stops[0].skippedBy, ['b', 'a']);
});

test('a vote moves the voter to the new option', () => {
  const t = castVote(trip, 'v1', 'o1', 'a');
  assert.deepEqual(t.votes[0].options.map((o) => o.voterIds), [['a'], []]);
});

test('forks keep the plan but drop the group’s bookings and skips', () => {
  const f = forkTrip(trip, 'new', 'c');
  assert.equal(f.authorId, 'c');
  assert.equal(f.forkedFromId, 't1');
  assert.equal(f.visibility, 'private');
  assert.deepEqual(f.members, [{ userId: 'c', role: 'owner' }]);
  assert.deepEqual(f.days[0].stops[0].skippedBy, []);
  assert.deepEqual(f.days[0].stops[0].booking, { status: 'to_book', url: 'https://x', provider: undefined });
});

const row = (withPrivate: boolean) => ({
  id: trip.id,
  author_id: 'a',
  visibility: trip.visibility,
  published_at: '2026-06-20T00:00:00+00:00',
  forked_from_id: null,
  doc: publicDoc(trip),
  version: 3,
  ...(withPrivate
    ? {
        trip_members: [
          { user_id: 'a', role: 'owner' as const },
          { user_id: 'b', role: 'editor' as const },
        ],
        trip_private: { doc: privateDoc(trip) },
      }
    : { trip_private: null }),
});

test('members get the whole trip back from the two documents', () => {
  assert.deepEqual(fromRow(row(true)), { ...trip, forkedFromId: undefined });
});

test('the public document has no private details', () => {
  const doc = JSON.stringify(publicDoc(trip));
  for (const secret of ['X1', 'paidById', 'skippedBy":["b"', 'Dinner?']) assert.equal(doc.includes(secret), false, secret);
  assert.equal(doc.includes('https://x'), true);
});

test('outsiders see the plan without private details or the member list', () => {
  const t = fromRow(row(false));
  assert.deepEqual(t.members, [{ userId: 'a', role: 'owner' }]);
  assert.deepEqual(t.votes, []);
  assert.deepEqual(t.days[0].stops[0].booking, { status: 'booked', url: 'https://x' });
  assert.deepEqual(t.days[0].stops[0].skippedBy, []);
});

test('uuids are v4-shaped and unique', () => {
  const a = uuid();
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(a, uuid());
});

test('a fork can move to new dates and leave stops out', () => {
  const f = forkTrip(trip, 'new', 'c', { startDate: '2027-05-01', dropStopIds: ['s1'], title: ' My Lisbon ' });
  assert.equal(f.title, 'My Lisbon');
  assert.equal(f.startDate, '2027-05-01');
  assert.equal(f.endDate, '2027-05-04');
  assert.equal(f.days[0].date, '2027-05-01');
  assert.equal(f.days[0].stops.length, 0);
  assert.equal(f.slug, undefined);
});

test('slugs are short, readable and link-safe', () => {
  assert.equal(makeSlug('Portugal, coast to coast!', '3f9a7c00-1111'), 'portugal-coast-to-coast-3f9a');
  assert.equal(makeSlug('São Miguel & Açores', 'abcd'), 'sao-miguel-acores-abcd');
  assert.equal(makeSlug('🌴', 'abcd-ef'), 'abcd');
});

test('forking leaves the author’s photos behind', () => {
  const withPhotos: Trip = structuredClone(trip);
  withPhotos.days[0].stops[0].photos = ['/trips/x/a.jpg'];
  const copy = forkTrip(withPhotos, 't2', 'me');
  assert.equal('photos' in copy.days[0].stops[0], false);
  assert.deepEqual(withPhotos.days[0].stops[0].photos, ['/trips/x/a.jpg']);
});

test('skipping whole days when forking shortens the trip', () => {
  const long: Trip = structuredClone(trip);
  long.startDate = '2026-08-28';
  long.endDate = '2026-08-31';
  long.days = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, date: `2026-08-${28 + i}`, stops: [] }));
  const copy = forkTrip(long, 't2', 'me', { startDate: '2027-06-01', dropDayIds: ['a', 'b'] });
  assert.deepEqual(copy.days.map((d) => [d.id, d.date]), [['c', '2027-06-01'], ['d', '2027-06-02']]);
  assert.equal(copy.startDate, '2027-06-01');
  assert.equal(copy.endDate, '2027-06-02');
  // Skipping every day keeps the plan rather than making an empty trip.
  assert.equal(forkTrip(long, 't3', 'me', { dropDayIds: ['a', 'b', 'c', 'd'] }).days.length, 4);
});

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { CARRY_KEY, loadCarried, readCarried, returnCarried, saveCarried, takeCarried, VISITOR_ID } from './carry-over.ts';
import { forkTrip, uuid } from './trip-ops.ts';
import type { Trip } from './types.ts';

// A stand-in for the browser's localStorage.
const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};
beforeEach(() => mem.clear());

const sample: Trip = {
  id: 't-lisbon',
  title: 'Lisbon',
  destination: 'Lisbon',
  country: 'Portugal',
  coverEmoji: '🇵🇹',
  startDate: '2027-04-15',
  endDate: '2027-04-16',
  visibility: 'public',
  publishedAt: '2026-06-20',
  slug: 'lisbon-tlis',
  authorId: 'u-alex',
  members: [{ userId: 'u-alex', role: 'owner' }],
  days: [
    {
      id: 'd1',
      date: '2027-04-15',
      stops: [
        {
          id: 's1',
          title: 'Tram 28',
          kind: 'place',
          location: { lat: 38.71, lng: -9.13 },
          tags: ['history'],
          booking: { status: 'booked', ownerId: 'u-alex', url: 'https://example.com/tram', confirmationCode: 'X' },
          skippedBy: ['u-alex'],
          photos: ['/trips/x.jpg'],
        },
      ],
    },
    { id: 'd2', date: '2027-04-16', stops: [] },
  ],
  votes: [],
  expenses: [],
};

const visitorFork = () => forkTrip(sample, uuid(), VISITOR_ID, { startDate: '2027-05-01' });

test('a visitor fork survives a round trip through storage', () => {
  const fork = visitorFork();
  saveCarried([fork]);
  assert.deepEqual(loadCarried(), JSON.parse(JSON.stringify([fork])));
});

test('moving to an account swaps in the account id, keeps the trip id and empties storage', () => {
  const fork = visitorFork();
  fork.days[0].stops[0].skippedBy = [VISITOR_ID];
  fork.days[0].stops[0].booking.ownerId = VISITOR_ID;
  saveCarried([fork]);
  const [moved] = takeCarried('acct-1');
  assert.equal(moved.id, fork.id);
  assert.equal(moved.authorId, 'acct-1');
  assert.deepEqual(moved.members, [{ userId: 'acct-1', role: 'owner' }]);
  assert.deepEqual(moved.days[0].stops[0].skippedBy, ['acct-1']);
  assert.equal(moved.days[0].stops[0].booking.ownerId, 'acct-1');
  assert.equal(moved.forkedFromId, 't-lisbon');
  // A second tab signing in finds nothing to move.
  assert.deepEqual(takeCarried('acct-1'), []);
  assert.equal(mem.has(CARRY_KEY), false);
});

test('failed moves go back for next time, under the visitor id', () => {
  const fork = visitorFork();
  saveCarried([fork]);
  const taken = takeCarried('acct-1');
  returnCarried(taken, 'acct-1');
  const back = loadCarried();
  assert.equal(back.length, 1);
  assert.equal(back[0].authorId, VISITOR_ID);
});

test('sample trips and made-up ids never move', () => {
  mem.set(CARRY_KEY, JSON.stringify({ v: 1, trips: [sample, { ...visitorFork(), id: "x'; drop table trips; --" }] }));
  assert.deepEqual(takeCarried('acct-1'), []);
});

test('stored trips are forced private, and ownership and other people are stripped', () => {
  const evil = {
    ...visitorFork(),
    visibility: 'public',
    publishedAt: '2026-01-01',
    slug: 'hijack',
    authorId: 'someone-else',
    members: [
      { userId: 'someone-else', role: 'owner' },
      { userId: VISITOR_ID, role: 'viewer' },
    ],
    votes: [{ id: 'v', question: 'q', createdById: 'x', options: [], closed: false }],
    expenses: [{ id: 'e', description: 'd', amountCents: 1, currency: 'USD', paidById: 'x', sharedByIds: [] }],
    forkedFromId: 'not a trip',
    extra: '<script>alert(1)</script>',
  };
  evil.days[0].stops[0].booking = { status: 'booked', url: 'javascript:alert(1)', ownerId: 'someone-else', priceCents: -5 } as never;
  evil.days[0].stops[0].skippedBy = ['someone-else'];
  mem.set(CARRY_KEY, JSON.stringify({ v: 1, trips: [evil] }));
  const [t] = takeCarried('acct-1');
  assert.equal(t.visibility, 'private');
  assert.equal(t.publishedAt, undefined);
  assert.equal(t.slug, undefined);
  assert.equal(t.authorId, 'acct-1');
  assert.deepEqual(t.members, [{ userId: 'acct-1', role: 'owner' }]);
  assert.deepEqual(t.votes, []);
  assert.deepEqual(t.expenses, []);
  assert.equal(t.forkedFromId, undefined);
  assert.equal('extra' in t, false);
  assert.deepEqual(t.days[0].stops[0].booking, { status: 'booked' });
  assert.deepEqual(t.days[0].stops[0].skippedBy, []);
});

test('bad stops and days are dropped, long text is cut, junk never throws', () => {
  const fork = visitorFork();
  const raw = {
    ...fork,
    title: 'x'.repeat(5000),
    days: [
      {
        ...fork.days[0],
        stops: [
          ...fork.days[0].stops,
          { id: 'bad', title: 'No location', kind: 'place' },
          { id: 'bad2', title: 'Wrong kind', kind: 'teleport', location: { lat: 1, lng: 1 } },
          { id: 'bad3', title: 'Off the map', kind: 'place', location: { lat: 999, lng: 1 } },
        ],
      },
      { id: 'd9', date: 'someday', stops: [] },
      null,
    ],
  };
  mem.set(CARRY_KEY, JSON.stringify({ v: 1, trips: [raw] }));
  const [t] = loadCarried();
  assert.equal(t.title.length, 120);
  assert.equal(t.days.length, 1);
  assert.equal(t.days[0].stops.length, 1);
  for (const junk of ['', 'not json', 'null', '[]', '{"v":2,"trips":[]}', '{"v":1,"trips":"x"}', '{"v":1,"trips":[1,"a",null]}'])
    assert.deepEqual(readCarried(junk, 'acct-1'), []);
});

test('the same trip stored twice moves once', () => {
  const fork = visitorFork();
  mem.set(CARRY_KEY, JSON.stringify({ v: 1, trips: [fork, fork] }));
  assert.equal(takeCarried('acct-1').length, 1);
});

test('no storage at all is fine', () => {
  const saved = (globalThis as { localStorage?: unknown }).localStorage;
  delete (globalThis as { localStorage?: unknown }).localStorage;
  try {
    saveCarried([visitorFork()]);
    assert.deepEqual(loadCarried(), []);
    assert.deepEqual(takeCarried('acct-1'), []);
  } finally {
    (globalThis as { localStorage?: unknown }).localStorage = saved;
  }
});

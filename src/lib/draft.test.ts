import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canPublish, editedAgo, readiness, sortDrafts, unpublished } from './draft.ts';
import { fromRow, publicDoc } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const stop = (id: string, kind: Stop['kind'] = 'place', rated = false): Stop => ({
  id,
  title: id,
  kind,
  location: { lat: 1, lng: 2 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...(rated ? { review: { stars: 5 } } : {}),
});

const trip = (over: Partial<Trip> = {}): Trip => ({
  id: 'a',
  title: 'T',
  destination: 'D',
  country: 'C',
  coverEmoji: '🗺️',
  startDate: '2026-06-01',
  endDate: '2026-06-02',
  visibility: 'private',
  authorId: 'me',
  members: [{ userId: 'me', role: 'owner' }],
  days: [
    { id: 'd1', date: '2026-06-01', stops: [stop('s1')] },
    { id: 'd2', date: '2026-06-02', stops: [] },
  ],
  votes: [],
  expenses: [],
  ...over,
});

test('editedAgo reads like a person would say it', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  assert.equal(editedAgo(undefined, now), undefined);
  assert.equal(editedAgo('2026-12-31T11:59:40Z', now), 'just now');
  assert.equal(editedAgo('2026-12-31T11:55:00Z', now), '5 min ago');
  assert.equal(editedAgo('2026-12-31T09:00:00Z', now), '3 hr ago');
  assert.equal(editedAgo('2026-12-30T10:00:00Z', now), 'yesterday');
  assert.equal(editedAgo('2026-12-27T12:00:00Z', now), '4 days ago');
  assert.equal(editedAgo('2026-11-01T12:00:00Z', now), '2026-11-01');
  assert.equal(editedAgo('nonsense', now), undefined);
});

test('sortDrafts keeps drafts only, newest edit first, unedited last in order', () => {
  const list = [
    trip({ id: 'old', editedAt: '2026-12-01T00:00:00Z' }),
    trip({ id: 'pub', publishedAt: '2026-12-20', editedAt: '2026-12-30T00:00:00Z' }),
    trip({ id: 'none1' }),
    trip({ id: 'new', editedAt: '2026-12-31T00:00:00Z' }),
    trip({ id: 'none2' }),
  ];
  assert.deepEqual(sortDrafts(list).map((t) => t.id), ['new', 'old', 'none1', 'none2']);
});

test('readiness: an empty day blocks publishing, the rest are suggestions', () => {
  const items = readiness(trip(), '2026-12-31');
  assert.equal(canPublish(items), false);
  assert.equal(items.find((i) => i.key === 'stops')?.hint, '1 day has no stops yet.');
  assert.equal(items.find((i) => i.key === 'over')?.done, true);

  const filled = trip({
    days: [
      { id: 'd1', date: '2026-06-01', stops: [stop('s1', 'place', true), stop('f', 'flight')] },
      { id: 'd2', date: '2026-06-02', stops: [stop('s2')] },
    ],
  });
  const next = readiness(filled, '2026-05-01');
  assert.equal(canPublish(next), true);
  assert.equal(next.find((i) => i.key === 'over')?.done, false);
  assert.equal(next.find((i) => i.key === 'note')?.done, false);
  assert.equal(next.find((i) => i.key === 'ratings')?.done, false);
  const rated = readiness({ ...filled, blurb: 'Great', days: filled.days.map((d) => ({ ...d, stops: d.stops.map((s) => ({ ...s, review: { verdict: 'must' as const } })) })) }, '2026-12-31');
  assert.ok(rated.every((i) => i.done));
});

test('a day holding only the flight home counts as empty', () => {
  const t = trip({ days: [{ id: 'd1', date: '2026-06-01', stops: [{ ...stop('h', 'flight'), homeTravel: true } as Stop] }] });
  assert.equal(readiness(t)[0].done, false);
});

test('unpublished goes back to a private draft and keeps its link name', () => {
  const t = unpublished(trip({ visibility: 'public', publishedAt: '2026-12-01', slug: 'my-trip' }));
  assert.equal(t.visibility, 'private');
  assert.equal(t.publishedAt, undefined);
  assert.equal(t.slug, 'my-trip');
});

test('edit time stays off the public copy and comes back from the row', () => {
  const t = trip({ editedAt: '2026-12-31T00:00:00Z' });
  const doc = publicDoc(t) as Record<string, unknown>;
  assert.equal('editedAt' in doc, false);
  const back = fromRow({
    id: 'a',
    author_id: 'me',
    visibility: 'private',
    published_at: null,
    forked_from_id: null,
    doc: { ...publicDoc(t), editedAt: 'forged' } as never,
    version: 1,
    updated_at: '2026-12-31T05:00:00+00:00',
  });
  assert.equal(back.editedAt, '2026-12-31T05:00:00+00:00');
});

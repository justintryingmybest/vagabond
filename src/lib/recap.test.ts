import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  assignMedia,
  assignMediaToStops,
  clipHold,
  dateRange,
  photoHold,
  pickHighlights,
  projectRoute,
  recapPhotoPaths,
  recapStats,
  recapView,
  routeStops,
  sceneAt,
  showsPageRecap,
  videoTimeline,
} from './recap.ts';
import type { Stop, Trip } from './types.ts';

const stop = (id: string, kind: Stop['kind'], lat: number, lng: number, priceCents?: number): Stop => ({
  id,
  title: id,
  kind,
  location: { lat, lng },
  tags: [],
  booking: priceCents ? { status: 'booked', priceCents, currency: 'EUR' } : { status: 'not_needed' },
  skippedBy: [],
});

const trip: Trip = {
  id: 't1',
  title: 'Portugal',
  destination: 'Portugal',
  country: 'Portugal',
  coverEmoji: '🇵🇹',
  startDate: '2026-10-04',
  endDate: '2026-10-05',
  visibility: 'public',
  authorId: 'a',
  members: [
    { userId: 'a', role: 'owner' },
    { userId: 'b', role: 'editor' },
  ],
  days: [
    { id: 'd1', date: '2026-10-04', stops: [stop('fly', 'flight', 40, -74), stop('porto', 'place', 41.15, -8.61, 4000)] },
    { id: 'd2', date: '2026-10-05', stops: [stop('train', 'transit', 40, -8.6), stop('lisbon', 'food', 38.72, -9.14)] },
  ],
  votes: [],
  expenses: [],
};

test('the route leaves out flights and stats skip transit', () => {
  assert.deepEqual(routeStops(trip).map((s) => s.id), ['porto', 'train', 'lisbon']);
  const s = recapStats(trip);
  assert.equal(s.days, 2);
  assert.equal(s.stops, 2);
  assert.ok(s.km > 250 && s.km < 320, `km ${s.km}`);
  assert.equal(s.costPerPersonCents, 2000);
  assert.equal(s.currency, 'EUR');
});

test('routes fit the box with padding and keep north up', () => {
  const pts = projectRoute([{ lat: 41, lng: -8.6 }, { lat: 37, lng: -8.7 }], 400, 600, 40);
  for (const p of pts) {
    assert.ok(p.x >= 40 && p.x <= 360);
    assert.ok(p.y >= 40 - 1e-9 && p.y <= 560 + 1e-9);
  }
  assert.ok(pts[0].y < pts[1].y, 'the northern point is higher');
  assert.deepEqual(projectRoute([{ lat: 1, lng: 1 }], 100, 100, 10), [{ x: 50, y: 50 }]);
});

test('date ranges read naturally', () => {
  assert.equal(dateRange('2026-10-04', '2026-10-13'), 'Oct 4 – 13, 2026');
  assert.equal(dateRange('2026-09-28', '2026-10-03'), 'Sep 28 – Oct 3, 2026');
});

test('highlights spread along the route and keep both ends', () => {
  assert.deepEqual(pickHighlights(4, 6), [0, 1, 2, 3]);
  assert.deepEqual(pickHighlights(11, 6), [0, 2, 4, 6, 8, 10]);
});

test('the video timeline is continuous and voice-over pacing is slower', () => {
  const fast = videoTimeline(3, false);
  assert.deepEqual(fast.map((s) => s.kind), ['intro', 'stop', 'travel', 'stop', 'travel', 'stop', 'outro']);
  for (let i = 1; i < fast.length; i++) assert.equal(fast[i].start, fast[i - 1].end);
  const slow = videoTimeline(3, true);
  assert.ok(slow[slow.length - 1].end > fast[fast.length - 1].end + 5);
  assert.equal(sceneAt(fast, 0).kind, 'intro');
  assert.equal(sceneAt(fast, 999).kind, 'outro');
});

test('the video timeline takes a hold per highlight', () => {
  const scenes = videoTimeline([1.6, 4, 2.2], false);
  const stops = scenes.filter((s) => s.kind === 'stop');
  assert.deepEqual(stops.map((s) => Math.round((s.end - s.start) * 10) / 10), [1.6, 4, 2.2]);
  for (let i = 1; i < scenes.length; i++) assert.equal(scenes[i].start, scenes[i - 1].end);
});

test('photos hold shorter when there are many, clips play their own length within limits', () => {
  assert.ok(photoHold(15, false) < photoHold(4, false));
  assert.equal(clipHold(2.5, false), 2.5);
  assert.equal(clipHold(30, false), 4);
  assert.equal(clipHold(30, true), 6);
  assert.equal(clipHold(0.4, false), 1.5);
});

test('media spread over the route, several per stop when there are more media than stops', () => {
  assert.deepEqual(assignMedia(10, 0, 6).groups, [[], [], [], [], [], []]);
  const few = assignMedia(10, 3);
  assert.deepEqual(few.highlights, [0, 5, 9]);
  assert.deepEqual(few.groups, [[0], [1], [2]]);
  const many = assignMedia(4, 10);
  assert.deepEqual(many.highlights, [0, 1, 2, 3]);
  assert.deepEqual(many.groups.flat(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(many.groups.every((g) => g.length >= 2));
});

test('the page recap sees only the public trip: no prices, codes, expenses or travelers', () => {
  const secret: Trip = {
    ...trip,
    publishedAt: '2026-10-06',
    expenses: [{ id: 'e', description: 'Hotel', amountCents: 50000, currency: 'EUR', paidById: 'b', sharedByIds: ['a', 'b'] }],
    days: trip.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => ({ ...s, booking: { ...s.booking, confirmation: 'ABC123', url: 'https://example.com' } })),
    })),
  };
  const view = recapView(secret);
  assert.equal(recapStats(view).costPerPersonCents, undefined);
  assert.deepEqual(view.expenses, []);
  assert.deepEqual(view.members, [{ userId: 'a', role: 'owner' }]);
  const json = JSON.stringify(view);
  assert.ok(!json.includes('ABC123') && !json.includes('priceCents') && !json.includes('Hotel'));
});

test('a private fixed event shows only its kind in the page recap', () => {
  const t: Trip = {
    ...trip,
    anchor: { id: 'w', kind: 'wedding', title: 'Ana & Marko', date: '2026-10-05', location: { lat: 38.7212, lng: -9.1391 } },
    days: [trip.days[0], { ...trip.days[1], stops: [{ ...stop('lisbon', 'place', 38.7212, -9.1391), title: 'Ana & Marko', notes: 'Quinta X', anchorId: 'w' }] }],
  };
  const json = JSON.stringify(recapView(t));
  assert.ok(!json.includes('Ana') && !json.includes('Quinta'));
});

test('page recap photos: the author’s picks in trip order, else the first photos; only site photos', () => {
  const t: Trip = {
    ...trip,
    days: [
      { ...trip.days[0], stops: [{ ...stop('porto', 'place', 41, -8), photos: ['/trips/pt/a.jpg', 'https://evil.example/x.jpg', '/trips/pt/b.jpg'] }] },
      { ...trip.days[1], stops: [{ ...stop('lisbon', 'place', 38, -9), photos: ['/trips/pt/c.jpg'] }] },
    ],
  };
  assert.deepEqual(recapPhotoPaths(t), ['/trips/pt/a.jpg', '/trips/pt/b.jpg', '/trips/pt/c.jpg']);
  assert.deepEqual(recapPhotoPaths(t, 2), ['/trips/pt/a.jpg', '/trips/pt/b.jpg']);
  const picked = { ...t, recap: { photos: ['/trips/pt/c.jpg', '/trips/pt/a.jpg', '/trips/pt/gone.jpg'] } };
  assert.deepEqual(recapPhotoPaths(picked), ['/trips/pt/a.jpg', '/trips/pt/c.jpg']);
  assert.deepEqual(recapPhotoPaths({ ...t, recap: { photos: [] } }), []);
});

test('only published, public trips with a route show a page recap, unless the author hid it', () => {
  const pub: Trip = { ...trip, publishedAt: '2026-10-06' };
  assert.ok(showsPageRecap(pub));
  assert.ok(!showsPageRecap(trip));
  assert.ok(!showsPageRecap({ ...pub, visibility: 'members' }));
  assert.ok(!showsPageRecap({ ...pub, recap: { hidden: true } }));
});

test('photos with known stops show at their own stops', () => {
  const r = assignMediaToStops(['a', 'b', 'c', 'd'], ['c', 'a', 'c']);
  assert.deepEqual(r, { highlights: [0, 2], groups: [[1], [0, 2]] });
  assert.equal(assignMediaToStops(['a'], ['hotel']), null);
  assert.equal(assignMediaToStops(['a'], []), null);
});

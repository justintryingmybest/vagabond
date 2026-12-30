import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assignMedia, clipHold, dateRange, photoHold, pickHighlights, projectRoute, recapStats, routeStops, sceneAt, videoTimeline } from './recap.ts';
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

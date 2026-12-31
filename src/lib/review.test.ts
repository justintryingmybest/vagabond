import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanNote, cleanReview, condense, REVIEW_NOTE_MAX, REVIEW_PHOTOS_MAX, setDayBlurb, setReview, setTripBlurb, TRIP_BLURB_MAX } from './review.ts';
import { forkTrip, fromRow, publicDoc } from './trip-ops.ts';
import type { Stop, StopReview, Trip } from './types.ts';

const stop = (id: string, kind: Stop['kind'] = 'place', review?: StopReview): Stop => ({
  id,
  title: id,
  kind,
  location: { lat: 43.5, lng: 16.4 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...(review ? { review } : {}),
});

const day = (n: number, stops: Stop[]) => ({ id: `d${n}`, date: `2027-06-${String(n).padStart(2, '0')}`, stops });

const trip: Trip = {
  id: 't',
  title: 'Coast',
  destination: 'Split',
  country: 'Croatia',
  coverEmoji: '🌊',
  startDate: '2027-06-01',
  endDate: '2027-06-07',
  visibility: 'public',
  authorId: 'a',
  members: [{ userId: 'a', role: 'owner' }],
  days: [
    day(1, [stop('flight-in', 'flight')]),
    day(2, [stop('old-town', 'place', { verdict: 'must', stars: 5 }), stop('souvenirs', 'place', { verdict: 'skippable' })]),
    day(3, [stop('beach', 'place', { verdict: 'skippable' }), stop('ok-lunch', 'food', { stars: 2 })]),
    day(4, [stop('ferry', 'transit'), stop('kayak', 'excursion', { stars: 5 })]),
    day(5, [stop('island', 'excursion', { verdict: 'must' })]),
    day(6, [stop('museum', 'place')]),
    day(7, [stop('flight-home', 'flight')]),
  ],
  votes: [],
  expenses: [],
};

test('cleanReview keeps only valid values', () => {
  assert.deepEqual(cleanReview({ stars: 4.6, verdict: 'must', note: '  Go  early\n' }), { stars: 5, verdict: 'must', note: 'Go early' });
  assert.equal(cleanReview({ stars: 9, verdict: 'maybe', note: '   ' }), undefined);
  assert.equal(cleanReview('5 stars'), undefined);
  assert.equal(cleanReview([1]), undefined);
  assert.deepEqual(cleanReview({ stars: 0, note: 'ok', extra: '<script>' }), { note: 'ok' });
});

test('notes are plain, one line and capped by characters', () => {
  assert.equal(cleanNote('a\u202Ebc\u0000d\u200B'), 'a bc d');
  const long = '🌊'.repeat(REVIEW_NOTE_MAX + 20);
  const out = cleanNote(long)!;
  assert.equal([...out].length, REVIEW_NOTE_MAX);
  assert.ok(!out.includes('\uFFFD'));
  assert.equal(cleanNote(42), undefined);
});

test('setReview sets and clears one stop', () => {
  const rated = setReview(trip, 'museum', { stars: 3, note: 'Quick visit' });
  assert.deepEqual(rated.days[5].stops[0].review, { stars: 3, note: 'Quick visit' });
  const cleared = setReview(rated, 'museum', undefined);
  assert.equal('review' in cleared.days[5].stops[0], false);
});

test('reviews are public but cleaned', () => {
  const dirty = setReview(trip, 'museum', { stars: 3 });
  (dirty.days[5].stops[0] as Stop).review = { stars: 3, note: 'x'.repeat(500), bogus: 1 } as StopReview;
  const pub = publicDoc(dirty);
  assert.equal(pub.days[5].stops[0].review?.note?.length, REVIEW_NOTE_MAX);
  assert.equal('bogus' in (pub.days[5].stops[0].review ?? {}), false);
  const back = fromRow({ id: 't', author_id: 'a', visibility: 'public', published_at: null, forked_from_id: null, doc: { ...pub, days: [{ ...pub.days[0], stops: [{ ...pub.days[0].stops[0], review: { stars: 'lots' } as unknown as StopReview }] }] }, version: 1 });
  assert.equal(back.days[0].stops[0].review, undefined);
});

test('forks keep the original ratings and blurbs, credited, and start with none of their own', () => {
  const src = setDayBlurb(setTripBlurb(trip, 'Slow pace, book ferries early.'), 'd2', 'Long walking day');
  const fork = forkTrip(src, 'f', 'b', { authorName: 'Justin' });
  assert.deepEqual(fork.origin, { authorName: 'Justin', blurb: 'Slow pace, book ferries early.' });
  assert.equal(fork.blurb, undefined);
  assert.equal(fork.days[1].originBlurb, 'Long walking day');
  assert.equal(fork.days[1].blurb, undefined);
  assert.deepEqual(fork.days[1].stops[0].originReview, { verdict: 'must', stars: 5 });
  assert.ok(fork.days.every((d) => d.stops.every((s) => !s.review)));
  // The fork's must dos still drive condensing.
  assert.deepEqual(condense(fork, { days: 4 }).dropDayIds, ['d3', 'd4', 'd6']);
  // Forking the fork, with nothing new written, passes Justin's text along.
  const again = forkTrip(fork, 'g', 'c', { authorName: 'Sam' });
  assert.equal(again.origin?.authorName, 'Justin');
  assert.deepEqual(again.days[1].stops[0].originReview, { verdict: 'must', stars: 5 });
  // Once Sam rates something, Sam's take is what the next fork carries.
  const samRated = setReview(fork, 'museum', { stars: 4 });
  const third = forkTrip(samRated, 'h', 'c', { authorName: 'Sam' });
  assert.equal(third.origin?.authorName, 'Sam');
  assert.deepEqual(third.days[5].stops[0].originReview, { stars: 4 });
});

test('day and trip blurbs are cleaned, capped and cleared', () => {
  const t = setTripBlurb(trip, 'x'.repeat(TRIP_BLURB_MAX + 50));
  assert.equal(t.blurb?.length, TRIP_BLURB_MAX);
  assert.equal(setTripBlurb(t, '   ').blurb, undefined);
  const d = setDayBlurb(trip, 'd2', ' Busy\n\nday ');
  assert.equal(d.days[1].blurb, 'Busy day');
  assert.equal('blurb' in setDayBlurb(d, 'd2', '').days[1], false);
  const pub = publicDoc({ ...trip, origin: { authorName: '', blurb: 'x' }, days: [{ ...trip.days[0], blurb: 7 as unknown as string }] });
  assert.equal(pub.origin, undefined);
  assert.equal('blurb' in pub.days[0], false);
});

test('condense keeps first, last and must-do days, and drops skippables first', () => {
  const plan = condense(trip, { days: 4 });
  assert.equal(plan.days, 4);
  // Day 1 and 7 (flights) stay; days 2 and 5 hold must dos.
  assert.deepEqual(plan.dropDayIds, ['d3', 'd4', 'd6']);
  assert.deepEqual(plan.dropStopIds, ['souvenirs']);
  assert.deepEqual(plan.missedMustDos, []);
  assert.deepEqual(plan.travelToCheck.map((s) => s.id), ['ferry']);
  // The fork follows the plan: four days in a row.
  const fork = forkTrip(trip, 'f', 'b', { dropDayIds: plan.dropDayIds, dropStopIds: plan.dropStopIds });
  assert.equal(fork.days.length, 4);
  assert.equal(fork.endDate, '2027-06-04');
  assert.deepEqual(fork.days[1].stops.map((s) => s.id), ['old-town']);
});

test('condense prefers higher-rated days, and warns when must dos must go', () => {
  // 5 days: the kayak (5 stars) beats the museum (unrated) and the beach (skippable).
  assert.deepEqual(condense(trip, { days: 5 }).dropDayIds, ['d3', 'd6']);
  const tight = condense(trip, { days: 3 });
  assert.equal(tight.days, 3);
  assert.deepEqual(tight.missedMustDos.map((s) => s.id), ['island']);
});

test('condense never drops locked days and never goes below them', () => {
  const plan = condense(trip, { days: 2, lockedDayIds: ['d6'] });
  assert.equal(plan.days, 3);
  assert.ok(!plan.dropDayIds.includes('d6'));
  // Asking for the full length changes nothing.
  const full = condense(trip, { days: 7 });
  assert.deepEqual([full.dropDayIds, full.dropStopIds], [[], []]);
});

test('photos of what was ordered are cleaned, capped and go with the review into forks', () => {
  const u = (n: number) => `upload/0b6f8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b/0000000${n}-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg`;
  assert.deepEqual(
    cleanReview({ photos: [u(1), 'https://evil.example/pixel.gif', u(1), '/trips/x/a.jpg', 7, u(2), u(3), u(4)] }),
    { photos: [u(1), '/trips/x/a.jpg', u(2), u(3)] },
  );
  assert.equal(REVIEW_PHOTOS_MAX, 4);
  assert.equal(cleanReview({ photos: ['javascript:alert(1)'] }), undefined);
  assert.equal(cleanReview({ photos: 'upload/x' }), undefined);
  const rated = setReview(trip, 'ok-lunch', { stars: 4, photos: [u(1)] });
  const fork = forkTrip(rated, 'f', 'b', { authorName: 'Justin' });
  assert.deepEqual(fork.days[2].stops[1].originReview, { stars: 4, photos: [u(1)] });
  assert.equal(fork.days[2].stops[1].review, undefined);
});

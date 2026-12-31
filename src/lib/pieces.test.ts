import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanPieceText,
  forkChanges,
  forkTree,
  pieceForkOptions,
  pieceTitle,
  privateCopies,
  setForkNote,
  takeInto,
} from './pieces.ts';
import { publicDoc, forkTrip } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const at = { lat: 38.7, lng: -9.1 };
const stop = (id: string, title: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title,
  kind: 'place',
  location: at,
  tags: [],
  skippedBy: [],
  booking: { status: 'not_needed' },
  ...extra,
});

const alex: Trip = {
  id: 't-alex',
  title: 'Lisbon',
  destination: 'Lisbon',
  country: 'Portugal',
  coverEmoji: '🚋',
  startDate: '2026-06-10',
  endDate: '2026-06-12',
  visibility: 'public',
  publishedAt: '2026-06-20',
  authorId: 'u-alex',
  members: [{ userId: 'u-alex', role: 'owner' }],
  days: [
    { id: 'a1', date: '2026-06-10', title: 'Viewpoints', stops: [stop('a1a', 'Miradouro', { startTime: '09:00' }), stop('a1b', 'Tram 28', { startTime: '11:00', kind: 'transit' })] },
    {
      id: 'a2',
      date: '2026-06-11',
      title: 'Belém',
      blurb: 'Go early.',
      stops: [
        stop('a2a', 'Jerónimos', {
          startTime: '10:00',
          photos: ['/trips/x/a.jpg'],
          review: { verdict: 'must', note: 'Worth the line' },
          booking: { status: 'booked', confirmationCode: 'SECRET', priceCents: 1200, url: 'https://example.com' },
          skippedBy: ['u-sam'],
        }),
        stop('a2b', 'Belém Tower', { startTime: '13:00' }),
      ],
    },
    { id: 'a3', date: '2026-06-12', title: 'LX Factory', stops: [stop('a3a', 'LX Factory')] },
  ],
  votes: [],
  expenses: [],
};

const mine: Trip = {
  ...alex,
  id: 't-mine',
  title: 'Portugal',
  startDate: '2027-05-01',
  endDate: '2027-05-02',
  visibility: 'private',
  publishedAt: undefined,
  authorId: 'u-me',
  members: [{ userId: 'u-me', role: 'owner' }],
  days: [
    { id: 'm1', date: '2027-05-01', stops: [stop('m1a', 'Porto Ribeira', { startTime: '08:00' }), stop('m1b', 'Dinner', { startTime: '19:00' })] },
    { id: 'm2', date: '2027-05-02', stops: [] },
  ],
};

test('taking a stop credits its traveler and leaves their private details behind', () => {
  const out = takeInto(mine, alex, 'Alex', { stopId: 'a2a' }, { dayId: 'm1' }, 'p1');
  const day = out.days[0];
  assert.deepEqual(day.stops.map((s) => s.title), ['Porto Ribeira', 'Jerónimos', 'Dinner']);
  const s = day.stops[1];
  assert.equal(s.id, 'p1-s0');
  assert.deepEqual(s.from, { tripId: 't-alex', title: 'Lisbon', authorName: 'Alex', stopId: 'a2a' });
  assert.deepEqual(s.originReview, { verdict: 'must', note: 'Worth the line' });
  assert.equal(s.review, undefined);
  assert.equal(s.photos, undefined);
  assert.deepEqual(s.skippedBy, []);
  assert.deepEqual(s.booking, { status: 'to_book', url: 'https://example.com' });
  assert.deepEqual(out.mixedFrom, [{ tripId: 't-alex', title: 'Lisbon', authorName: 'Alex' }]);
  // Same edit again gives the same ids, so a retried save matches.
  assert.deepEqual(takeInto(mine, alex, 'Alex', { stopId: 'a2a' }, { dayId: 'm1' }, 'p1'), out);
});

test('taking days adds them after your last day, with the day blurb kept as theirs', () => {
  const out = takeInto(mine, alex, 'Alex', { dayIds: ['a2', 'a3'] }, { atEnd: true }, 'p2');
  assert.equal(out.days.length, 4);
  assert.deepEqual(out.days.slice(2).map((d) => d.date), ['2027-05-03', '2027-05-04']);
  assert.equal(out.endDate, '2027-05-04');
  assert.equal(out.days[2].originBlurb, 'Go early.');
  assert.equal(out.days[2].from?.dayId, 'a2');
  assert.equal(out.days[2].stops[0].from?.stopId, 'a2a');
});

test('taking days onto one of yours merges their stops by time', () => {
  const out = takeInto(mine, alex, 'Alex', { dayIds: ['a2'] }, { dayId: 'm1' }, 'p3');
  assert.deepEqual(out.days[0].stops.map((s) => s.title), ['Porto Ribeira', 'Jerónimos', 'Belém Tower', 'Dinner']);
  assert.equal(out.days.length, 2);
});

test('a fork of the same trip is not listed as mixed in, and your own trip is left alone', () => {
  const fork = { ...mine, forkedFromId: 't-alex' };
  assert.equal(takeInto(fork, alex, 'Alex', { stopId: 'a3a' }, { dayId: 'm2' }, 'p').mixedFrom, undefined);
  assert.equal(takeInto(alex, alex, 'Alex', { stopId: 'a3a' }, { dayId: 'a1' }, 'p'), alex);
});

test('home travel and the fixed event cannot be taken', () => {
  const t = { ...alex, days: [{ ...alex.days[0], stops: [stop('h', 'Home', { homeTravel: true }), stop('e', 'Wedding', { anchorId: 'x' })] }] };
  assert.equal(takeInto(mine, t, 'Alex', { stopId: 'h' }, { dayId: 'm1' }, 'p'), mine);
  assert.equal(takeInto(mine, t, 'Alex', { stopId: 'e' }, { dayId: 'm1' }, 'p'), mine);
  const days = takeInto(mine, t, 'Alex', { dayIds: ['a1'] }, { atEnd: true }, 'p');
  assert.equal(days.days[2].stops.length, 0);
});

test('a new trip of pieces is a fork of only those pieces', () => {
  const opts = pieceForkOptions(alex, { stopId: 'a2b' });
  const copy = forkTrip(alex, 'new', 'u-me', { ...opts, authorName: 'Alex' });
  assert.equal(copy.forkedFromId, 't-alex');
  assert.equal(copy.days.length, 1);
  assert.deepEqual(copy.days[0].stops.map((s) => s.id), ['a2b']);
  const two = forkTrip(alex, 'new', 'u-me', { ...pieceForkOptions(alex, { dayIds: ['a1', 'a3'] }), authorName: 'Alex' });
  assert.deepEqual(two.days.map((d) => d.title), ['Viewpoints', 'LX Factory']);
  assert.equal(pieceTitle(alex, { dayIds: ['a2'] }), 'Belém in Lisbon');
  assert.equal(pieceTitle(alex, { dayIds: ['a1', 'a3'] }), '2 days in Lisbon');
  assert.equal(pieceTitle(alex, { stopId: 'a2b' }), 'Belém Tower');
});

test('credits and notes are cleaned, and bad ones dropped', () => {
  const dirty = {
    ...mine,
    forkNote: `  hi\u202e there ${'x'.repeat(400)}`,
    mixedFrom: [
      { tripId: 't-alex', title: 'Lisbon', authorName: 'Alex' },
      { tripId: 't-alex', title: 'dup', authorName: 'Alex' },
      { tripId: 'bad id!', title: 'x', authorName: 'y' },
    ],
    days: [{ ...mine.days[0], from: { tripId: 't-alex', title: 'L', authorName: 'A' } }],
  } as unknown as Trip;
  const out = cleanPieceText(dirty);
  assert.equal([...out.forkNote!].length, 280);
  assert.ok(!out.forkNote!.includes('\u202e'));
  assert.equal(out.mixedFrom?.length, 1);
  assert.equal(out.days[0].from, undefined); // a day credit needs its day id
  assert.equal(setForkNote(mine, '   ').forkNote, undefined);
  // The published copy carries the cleaned text.
  assert.equal(publicDoc(dirty).mixedFrom?.length, 1);
});

test('forking does not copy the note the forked trip sent its own original', () => {
  const copy = forkTrip({ ...alex, forkNote: 'to someone else' }, 'c', 'u-me');
  assert.equal(copy.forkNote, undefined);
});

const published = (t: Trip, author: string, date: string): Trip => ({ ...t, visibility: 'public', publishedAt: date, authorId: author });

test('the fork tree shows only published forks and pieces, with what changed', () => {
  // Maya forked Alex's trip: dropped the LX Factory day and Belém Tower, added a bakery.
  let maya = forkTrip(alex, 't-maya', 'u-maya', { dropDayIds: ['a3'], dropStopIds: ['a2b'], authorName: 'Alex' });
  maya = { ...maya, days: maya.days.map((d) => (d.id === 'a2' ? { ...d, stops: [...d.stops, stop('mb', 'Pastéis de Belém')] } : d)) };
  maya = published(setForkNote(maya, 'Tram 28 was packed by ten.'), 'u-maya', '2026-08-01');
  // Riley forked Maya's and kept it as is.
  const riley = published(forkTrip(maya, 't-riley', 'u-riley'), 'u-riley', '2026-09-01');
  // Priya took Belém into her own trip.
  const priya = published(takeInto(mine, alex, 'Alex', { dayIds: ['a2'] }, { atEnd: true }, 'pp'), 'u-priya', '2026-07-01');
  // Sam forked too, but kept it private.
  const sam = forkTrip(alex, 't-sam', 'u-sam');

  const tree = forkTree(alex, [alex, maya, riley, priya, sam]);
  assert.deepEqual(tree.map((n) => [n.trip.id, n.via]), [['t-maya', 'fork'], ['t-mine', 'pieces']]);
  assert.deepEqual(tree[0].changes, ['Made it 2 days instead of 3', 'Left out Belém Tower', 'Added Pastéis de Belém']);
  assert.equal(tree[0].note, 'Tram 28 was packed by ten.');
  assert.deepEqual(tree[0].children.map((n) => n.trip.id), ['t-riley']);
  assert.deepEqual(tree[0].children[0].changes, ['Kept the plan, on their own dates']);
  assert.deepEqual(tree[1].changes, ['Took Day 2 (Belém)']);
  assert.equal(tree[1].note, undefined);
  // 3 forks counted (Maya, Sam, and one more), 1 published.
  assert.equal(privateCopies(3, tree), 2);
  assert.equal(privateCopies(0, tree), 0);
});

test('fork changes name mixed-in trips and own flights', () => {
  const lisbon2 = forkTrip(alex, 'f', 'u-me');
  const withFlight = {
    ...lisbon2,
    mixedFrom: [{ tripId: 't-jordan', title: 'Oktoberfest', authorName: 'Jordan' }],
    days: lisbon2.days.map((d, i) => (i === 0 ? { ...d, stops: [stop('fl', 'Flight', { kind: 'flight' }), ...d.stops] } : d)),
  };
  assert.deepEqual(forkChanges(alex, withFlight, 'fork'), ['Used their own flights', 'Mixed in Jordan’s “Oktoberfest”']);
});

test('the tree stops at its limits', () => {
  const forks = Array.from({ length: 5 }, (_, i) => published(forkTrip(alex, `f${i}`, 'u'), 'u', `2026-0${i + 1}-01`));
  assert.equal(forkTree(alex, forks, { limit: 3 }).length, 3);
  // Newest first.
  assert.equal(forkTree(alex, forks)[0].trip.id, 'f4');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addSuggestion,
  bestWindows,
  blendedInterests,
  changesSince,
  cleanAnswers,
  groupPace,
  groupView,
  matchesMustDo,
  setTripDates,
  snapshotOf,
  splitSuggestions,
  splitUp,
  startVote,
  stopReasons,
  type GroupPerson,
  type Suggestion,
} from './group.ts';
import { privateDoc, publicDoc } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const person = (userId: string, freeDays: string[], extra: Partial<GroupPerson> = {}): GroupPerson => ({
  userId,
  answered: true,
  freeDays,
  interests: [],
  ...extra,
});
const range = (start: number, end: number, month = '2027-04') =>
  Array.from({ length: end - start + 1 }, (_, i) => `${month}-${String(start + i).padStart(2, '0')}`);

const stop = (id: string, title: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title,
  kind: 'place',
  location: { lat: 0, lng: 0 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...extra,
});

const trip = (extra: Partial<Trip> = {}): Trip => ({
  id: 't1',
  title: 'Lisbon',
  destination: 'Lisbon',
  country: 'Portugal',
  coverEmoji: '🇵🇹',
  startDate: '2027-04-15',
  endDate: '2027-04-16',
  visibility: 'private',
  authorId: 'a',
  members: [{ userId: 'a', role: 'owner' }],
  days: [
    { id: 'd1', date: '2027-04-15', stops: [stop('s1', 'Bairro Alto bars', { tags: ['nightlife'] })] },
    { id: 'd2', date: '2027-04-16', stops: [] },
  ],
  votes: [],
  expenses: [],
  ...extra,
});

test('cleans answers: bad dates, codes, interests and text go', () => {
  const a = cleanAnswers({
    freeDays: ['2027-04-02', 'nope', '2027-04-01', '2027-04-02'],
    home: 'bos',
    interests: ['culinary', 'hacking' as never],
    mustDo: '  Sintra\u202e  day\n trip ',
    budget: 9 as never,
    pace: 'relaxed',
  });
  assert.deepEqual(a.freeDays, ['2027-04-01', '2027-04-02']);
  assert.equal(a.home, undefined);
  assert.deepEqual(a.interests, ['culinary']);
  assert.equal(a.mustDo, 'Sintra day trip');
  assert.equal(a.budget, undefined);
  assert.equal(a.pace, 'relaxed');
});

test('the group sees no budgets, and dealbreakers without names', () => {
  const g = groupView(
    ['a', 'b'],
    {
      a: { freeDays: ['2027-04-01'], interests: [], budget: 3, avoid: 'no 6am starts' },
      b: { freeDays: [], interests: ['art'], budget: 1, avoid: 'clubs' },
    },
    'a',
  );
  assert.equal(g.budget, 1);
  assert.equal(g.budgetCount, 2);
  assert.deepEqual(g.avoid, ['clubs', 'no 6am starts']);
  assert.ok(!JSON.stringify(g.people).includes('budget'));
  assert.ok(!JSON.stringify(g.people).includes('avoid'));
  assert.equal(g.mine?.budget, 3);
});

test('best windows: everyone first, then longest, no overlaps', () => {
  const people = [
    person('a', [...range(9, 11), ...range(15, 18)]),
    person('b', [...range(15, 18), ...range(23, 25)]),
    person('c', [...range(10, 11), ...range(14, 19)]),
    person('d', []),
  ];
  const w = bestWindows(people);
  assert.equal(w[0].start, '2027-04-15');
  assert.equal(w[0].end, '2027-04-18');
  assert.deepEqual(w[0].going, ['a', 'b', 'c']);
  assert.deepEqual(w[0].missing, []);
  assert.deepEqual(w[0].waiting, ['d']);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].end < w[0].start || w[i].start > w[0].end);
});

test('best windows with a set length', () => {
  const people = [person('a', range(1, 10)), person('b', range(5, 12))];
  const w = bestWindows(people, { length: 3 });
  assert.equal(w[0].start, '2027-04-05');
  assert.equal(w[0].days, 3);
  assert.equal(w[0].going.length, 2);
});

test('blends interests and pace', () => {
  const people = [
    person('a', [], { interests: ['culinary', 'nightlife'], pace: 'relaxed' }),
    person('b', [], { interests: ['culinary', 'art'], pace: 'relaxed' }),
    person('c', [], { interests: ['culinary', 'museums'], pace: 'packed' }),
  ];
  assert.deepEqual(blendedInterests(people), ['culinary']);
  assert.deepEqual(groupPace(people), { pace: 'relaxed', count: 2, of: 3 });
});

test('must-do matching ignores accents and filler words', () => {
  assert.ok(matchesMustDo('Sintra day trip', 'Sintra day tour'));
  assert.ok(matchesMustDo('pasteis', 'Pastéis de Belém'));
  assert.ok(!matchesMustDo('day trip', 'Sintra day tour'));
});

test('reasons on a stop', () => {
  const people = [
    person('a', [], { interests: ['nightlife'] }),
    person('b', [], { interests: ['nightlife'], mustDo: 'Bairro Alto' }),
  ];
  const r = stopReasons(stop('s', 'Bairro Alto bars', { tags: ['nightlife'] }), people, (id) => (id === 'b' ? 'Sam' : 'You'));
  assert.deepEqual(r.map((x) => x.label), ['★ Sam’s must-do', '🌙 2 of 2 into nightlife']);
  assert.deepEqual(stopReasons(stop('f', 'Flight', { kind: 'flight' }), people, () => 'x'), []);
});

const sugg = (extra: Partial<Suggestion> = {}): Suggestion => ({
  id: 'g1',
  byId: 'c',
  dayId: 'd1',
  stop: { title: 'Fado dinner', kind: 'food', location: { lat: 1, lng: 1 }, tags: ['culinary'] },
  insteadOf: 's1',
  up: ['c', 'd'],
  down: ['a', 'b'],
  status: 'open',
  createdAt: '2027-01-01',
  ...extra,
});

test('split up keeps both, each side skips the other', () => {
  const t = trip();
  assert.equal(splitSuggestions(t, [sugg()]).length, 1);
  assert.equal(splitSuggestions(t, [sugg({ down: [] })]).length, 0);
  const out = splitUp(t, sugg(), 'n1');
  const [orig, added] = out.days[0].stops;
  assert.equal(orig.id, 's1');
  assert.deepEqual(orig.skippedBy, ['c', 'd']);
  assert.equal(added.id, 'n1');
  assert.deepEqual(added.skippedBy, ['a', 'b']);
});

test('adding a suggestion replaces the stop, or goes at the end of its day', () => {
  const replaced = addSuggestion(trip(), sugg(), 'n1');
  assert.deepEqual(replaced.days[0].stops.map((s) => s.id), ['n1']);
  const appended = addSuggestion(trip(), sugg({ insteadOf: undefined, dayId: 'd2' }), 'n2');
  assert.deepEqual(appended.days[1].stops.map((s) => s.id), ['n2']);
});

test('new dates keep the plans and only drop empty days', () => {
  const longer = setTripDates(trip({ roughMonth: '2027-04' }), '2027-05-01', '2027-05-03', 'x');
  assert.deepEqual(longer.days.map((d) => [d.id, d.date]), [
    ['d1', '2027-05-01'],
    ['d2', '2027-05-02'],
    ['x-3', '2027-05-03'],
  ]);
  assert.equal(longer.roughMonth, undefined);
  assert.equal(setTripDates(trip(), '2027-05-01', '2027-05-01', 'x').days.length, 1);
  const busy = trip();
  busy.days[1].stops.push(stop('s2', 'Museum'));
  assert.throws(() => setTripDates(busy, '2027-05-01', '2027-05-01', 'x'));
});

test('quick votes need a question and two options', () => {
  assert.throws(() => startVote(trip(), { id: 'v', question: 'Dinner?', options: ['A', ' a '.trim().toUpperCase()], by: 'a' }));
  const t = startVote(trip(), { id: 'v', question: ' Dinner? ', options: ['Fado', 'Tapas', ''], by: 'a' });
  assert.equal(t.votes[0].question, 'Dinner?');
  assert.deepEqual(t.votes[0].options.map((o) => o.id), ['v-1', 'v-2']);
});

test('changes since you last looked', () => {
  const t = trip();
  const before = snapshotOf(t, []);
  const next = { ...t, days: [t.days[0], { ...t.days[1], stops: [stop('s9', 'New')] }] };
  const lines = changesSince(before, next, [sugg({ up: ['c'] , down: [] })], 'a', (id) => (id === 'c' ? 'Alex' : 'x'));
  assert.deepEqual(lines, ['1 stop added', 'Alex suggested a stop', '1 new vote']);
  assert.deepEqual(changesSince(undefined, t, [], 'a', () => ''), []);
});

test('lock stays private, rough month stays with the plan', () => {
  const t = trip({ lockedAt: '2027-01-01', roughMonth: '2027-04' });
  assert.equal(publicDoc(t).lockedAt, undefined);
  assert.equal(publicDoc(t).roughMonth, '2027-04');
  assert.equal(privateDoc(t).lockedAt, '2027-01-01');
});

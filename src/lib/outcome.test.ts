import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addStopPhoto,
  cleanOutcome,
  followReality,
  nextStop,
  outcomeCounts,
  setOutcome,
  STOP_PHOTOS_MAX,
  tripPhase,
} from './outcome.ts';
import {
  clearOffline,
  listOffline,
  loadOffline,
  offlineCopy,
  offlineOwner,
  pendingFor,
  queueOutcome,
  removeOffline,
  saveOffline,
  withPending,
} from './offline-trip.ts';
import { canTakeStop, forkChanges, takeInto } from './pieces.ts';
import { stopPrice, tripFit } from './prices.ts';
import { mapDays } from './trip-map.ts';
import { routeStops } from './recap.ts';
import { forkTrip, fromRow, publicDoc, type TripRow } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const stop = (id: string, title: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title,
  kind: 'place',
  location: { lat: 43.5, lng: 16.4 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...extra,
});

const base: Trip = {
  id: 't1',
  title: 'Split',
  destination: 'Split',
  country: 'Croatia',
  coverEmoji: '🇭🇷',
  startDate: '2027-06-01',
  endDate: '2027-06-02',
  visibility: 'public',
  publishedAt: '2027-06-10',
  authorId: 'a',
  members: [
    { userId: 'a', role: 'owner' },
    { userId: 'b', role: 'editor' },
  ],
  days: [
    {
      id: 'd1',
      date: '2027-06-01',
      stops: [
        stop('s1', 'Diocletian’s Palace'),
        stop('s2', 'Kayak tour', {
          kind: 'excursion',
          booking: { status: 'booked', provider: 'Viator', confirmationCode: 'ABC123', priceCents: 9000, paidById: 'b' },
          cost: { lowCents: 4500, currency: 'EUR', per: 'person' },
        }),
        stop('s3', 'Konoba dinner', { kind: 'food' }),
      ],
    },
    { id: 'd2', date: '2027-06-02', stops: [stop('s4', 'Marjan hill', { skippedBy: ['a'] }), stop('s5', 'Ferry')] },
  ],
  votes: [{ id: 'v', question: 'Q', createdById: 'a', options: [], closed: false }],
  expenses: [{ id: 'e', description: 'x', amountCents: 100, currency: 'EUR', paidById: 'b', sharedByIds: ['a', 'b'] }],
};

const marked = () => {
  let t = setOutcome(base, 's1', { status: 'done' });
  t = setOutcome(t, 's2', { status: 'skipped' });
  t = setOutcome(t, 's3', { status: 'swapped', instead: { title: 'Pizza by the harbor', kind: 'food', location: { lat: 43.51, lng: 16.44 } } });
  return t;
};

test('cleanOutcome keeps good marks and drops bad ones', () => {
  assert.deepEqual(cleanOutcome({ status: 'done', extra: 1 }), { status: 'done' });
  assert.equal(cleanOutcome({ status: 'nope' }), undefined);
  assert.equal(cleanOutcome({ status: 'swapped' }), undefined, 'a swap needs what they did instead');
  assert.equal(cleanOutcome({ status: 'swapped', instead: { title: '   ' } }), undefined);
  const long = cleanOutcome({ status: 'swapped', instead: { title: `a\u202e${'b'.repeat(200)}`, kind: 'evil', location: { lat: 999, lng: 0 } } });
  assert.equal(long?.instead?.title.length, 80);
  assert.ok(!long?.instead?.title.includes('\u202e'));
  assert.equal(long?.instead?.kind, undefined);
  assert.equal(long?.instead?.location, undefined);
});

test('setOutcome marks and clears a stop', () => {
  const t = marked();
  assert.deepEqual(outcomeCounts(t), { done: 1, skipped: 1, swapped: 1, open: 2 });
  const cleared = setOutcome(t, 's1', undefined);
  assert.equal(cleared.days[0].stops[0].outcome, undefined);
  assert.ok(!('outcome' in cleared.days[0].stops[0]));
});

test('nextStop is the first unmarked stop I’m not skipping', () => {
  const t = marked();
  assert.equal(nextStop(t.days[0], 'a'), undefined);
  assert.equal(nextStop(t.days[1], 'a')?.id, 's5');
  assert.equal(nextStop(t.days[1], 'b')?.id, 's4');
});

test('tripPhase says where today falls', () => {
  assert.deepEqual(tripPhase(base, '2027-05-29'), { phase: 'before', daysToGo: 3 });
  assert.deepEqual(tripPhase(base, '2027-06-02'), { phase: 'during', dayIndex: 1 });
  assert.deepEqual(tripPhase(base, '2027-06-05'), { phase: 'after', daysSince: 3 });
});

test('forks follow what really happened unless asked for the plan', () => {
  const t = marked();
  const fork = forkTrip(t, 'f1', 'z');
  const titles = fork.days[0].stops.map((s) => s.title);
  assert.deepEqual(titles, ['Diocletian’s Palace', 'Pizza by the harbor']);
  const swapped = fork.days[0].stops[1];
  assert.equal(swapped.kind, 'food');
  assert.deepEqual(swapped.location, { lat: 43.51, lng: 16.44 });
  assert.ok(fork.days.every((d) => d.stops.every((s) => !s.outcome)), 'a fork starts unmarked');
  const planned = forkTrip(t, 'f2', 'z', { asPlanned: true });
  assert.deepEqual(planned.days[0].stops.map((s) => s.title), ['Diocletian’s Palace', 'Kayak tour', 'Konoba dinner']);
  assert.ok(planned.days.every((d) => d.stops.every((s) => !s.outcome)));
});

test('followReality leaves an unmarked trip alone', () => {
  assert.equal(followReality(base), base);
});

test('recap route skips skipped stops and draws swaps where they happened', () => {
  const route = routeStops(marked());
  assert.deepEqual(route.map((s) => s.id), ['s1', 's3', 's4', 's5']);
  assert.equal(route[1].title, 'Pizza by the harbor');
});

test('outcomes are cleaned on publish and on load', () => {
  const t = setOutcome(base, 's1', { status: 'done' });
  (t.days[0].stops[1] as unknown as { outcome: unknown }).outcome = { status: 'hacked' };
  const doc = publicDoc(t);
  assert.deepEqual(doc.days[0].stops[0].outcome, { status: 'done' });
  assert.ok(!('outcome' in doc.days[0].stops[1]));
  const row: TripRow = { id: 't1', author_id: 'a', visibility: 'public', published_at: null, forked_from_id: null, doc, version: 1 };
  (row.doc.days[0].stops[2] as unknown as { outcome: unknown }).outcome = { status: 'swapped', instead: { title: 42 } };
  const loaded = fromRow(row);
  assert.deepEqual(loaded.days[0].stops[0].outcome, { status: 'done' });
  assert.ok(!('outcome' in loaded.days[0].stops[2]));
});

test('addStopPhoto adds up to the limit, without repeats', () => {
  let t = base;
  for (let i = 0; i < STOP_PHOTOS_MAX + 2; i++) t = addStopPhoto(t, 's1', `/trips/x/p${i}.jpg`);
  t = addStopPhoto(t, 's1', '/trips/x/p0.jpg');
  assert.equal(t.days[0].stops[0].photos?.length, STOP_PHOTOS_MAX);
});

// Offline copies --------------------------------------------------------------

class MemoryStorage {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const store = new MemoryStorage();
(globalThis as { localStorage?: unknown }).localStorage = store;

test('the offline copy keeps booking codes but not money or other people', () => {
  const copy = offlineCopy(base, 'a');
  assert.deepEqual(copy.members, [{ userId: 'a', role: 'owner' }]);
  assert.deepEqual(copy.votes, []);
  assert.deepEqual(copy.expenses, []);
  const kayak = copy.days[0].stops[1].booking;
  assert.deepEqual(kayak, { status: 'booked', provider: 'Viator', confirmationCode: 'ABC123' });
  assert.deepEqual(copy.days[1].stops[0].skippedBy, ['a']);
  assert.deepEqual(offlineCopy(base, 'b').days[1].stops[0].skippedBy, []);
});

test('save, load, queue marks and remove', () => {
  store.map.clear();
  assert.equal(saveOffline('outsider', base, '2027-06-01'), false, 'only travelers on the trip');
  assert.ok(saveOffline('a', base, '2027-06-01'));
  const got = loadOffline('a', 't1', '2027-06-01');
  assert.equal(got?.trip.days[0].stops[1].booking.confirmationCode, 'ABC123');
  assert.equal(got?.trip.days[0].stops[1].booking.priceCents, undefined);
  assert.equal(loadOffline('b', 't1', '2027-06-01'), undefined, 'other accounts on the device don’t see it');

  assert.ok(queueOutcome('a', { tripId: 't1', stopId: 's1', outcome: { status: 'skipped' } }, '2027-06-01'));
  assert.ok(queueOutcome('a', { tripId: 't1', stopId: 's1', outcome: { status: 'done' } }, '2027-06-01'));
  const pending = pendingFor('a', 't1', '2027-06-01');
  assert.equal(pending.length, 1);
  assert.equal(withPending(got!.trip, pending).days[0].stops[0].outcome?.status, 'done');
  assert.equal(queueOutcome('a', { tripId: 'other', stopId: 's1' }, '2027-06-01'), false);

  removeOffline('a', 't1', '2027-06-01');
  assert.equal(loadOffline('a', 't1', '2027-06-01'), undefined);
  assert.equal(pendingFor('a', 't1', '2027-06-01').length, 0);
});

test('saved trips expire a few days after the trip ends', () => {
  store.map.clear();
  assert.ok(saveOffline('a', base, '2027-06-01'));
  assert.equal(listOffline('a', '2027-06-05').length, 1);
  assert.equal(listOffline('a', '2027-06-06').length, 0);
  assert.equal(store.map.size, 0, 'expired copies are deleted, not just hidden');
  assert.equal(saveOffline('a', base, '2027-06-09'), false);
});

test('tampered storage is rebuilt or dropped', () => {
  store.map.clear();
  saveOffline('a', base, '2027-06-01');
  const key = [...store.map.keys()][0];
  const box = JSON.parse(store.map.get(key)!);
  box.trips[0].trip.days[0].stops[0].booking.priceCents = 5;
  box.trips[0].trip.days[0].stops[0].outcome = { status: 'bad' };
  box.trips[0].trip.evil = '<script>';
  store.map.set(key, JSON.stringify(box));
  const got = loadOffline('a', 't1', '2027-06-01')!;
  assert.equal(got.trip.days[0].stops[0].booking.priceCents, undefined);
  assert.equal(got.trip.days[0].stops[0].outcome, undefined);
  assert.ok(!('evil' in got.trip));
  store.map.set(key, '{not json');
  assert.equal(loadOffline('a', 't1', '2027-06-01'), undefined);
});

test('clearOffline removes every account’s copies and nothing else', () => {
  store.map.clear();
  store.setItem('tripfork.visitor-trips.v1', 'keep');
  saveOffline('a', base, '2027-06-01');
  saveOffline('b', base, '2027-06-01');
  assert.equal(offlineOwner(), 'b');
  clearOffline();
  assert.equal(offlineOwner(), undefined);
  assert.deepEqual([...store.map.keys()], ['tripfork.visitor-trips.v1']);
});

// With pieces, fork trees, totals and the trip map --------------------------------


test('pieces taken from a trip follow what really happened', () => {
  const src = marked();
  const dest: Trip = { ...base, id: 'mine', authorId: 'z', members: [{ userId: 'z', role: 'owner' }], days: [{ id: 'x1', date: '2027-07-01', stops: [] }] };
  assert.equal(canTakeStop(src.days[0].stops[1]), false, 'a skipped stop isn’t offered');
  const one = takeInto(dest, src, 'Justin', { stopId: 's3' }, { dayId: 'x1' }, 'p');
  const got = one.days[0].stops[0];
  assert.equal(got.title, 'Pizza by the harbor');
  assert.equal(got.kind, 'food');
  assert.equal(got.outcome, undefined);
  assert.equal(got.from?.stopId, 's3');
  const day = takeInto(dest, src, 'Justin', { dayIds: ['d1'] }, { atEnd: true }, 'q');
  assert.deepEqual(day.days[1].stops.map((s) => s.title), ['Diocletian’s Palace', 'Pizza by the harbor']);
  assert.ok(day.days[1].stops.every((s) => !s.outcome));
  assert.equal(day.days[1].stops[1].cost, undefined, 'the planned stop’s price doesn’t come with a swap');
});

test('the fork tree doesn’t blame a fork for stops the travelers skipped', () => {
  const src = marked();
  const fork = forkTrip(src, 'f1', 'z');
  const changes = forkChanges(src, fork, 'fork');
  assert.ok(!changes.some((c) => c.includes('Kayak')), changes.join(' | '));
});

test('totals leave out estimates for skipped and swapped stops, but keep what was paid', () => {
  let t = setOutcome(base, 's1', { status: 'skipped' });
  t = { ...t, days: t.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.id === 's1' ? { ...s, cost: { lowCents: 2000, currency: 'EUR', per: 'person' as const } } : s)) })) };
  assert.equal(stopPrice(t, t.days[0].stops[0], 'member'), undefined);
  const paid = setOutcome(base, 's2', { status: 'skipped' });
  assert.equal(stopPrice(paid, paid.days[0].stops[1], 'member')?.source, 'paid');
  assert.ok(tripFit(marked(), 'member').stopsPerDay <= tripFit(base, 'member').stopsPerDay);
});

test('the trip map pins swaps where they happened', () => {
  const days = mapDays(marked());
  const pin = days[0].stops.find((s) => s.stop.id === 's3')!;
  assert.deepEqual(pin.stop.location, { lat: 43.51, lng: 16.44 });
  assert.equal(pin.n, 3);
});

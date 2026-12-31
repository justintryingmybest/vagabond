import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanCost, dayCost, formatCost, formatTotal, setSharePaid, setStopCost, stopPrice, travelCosts, tripCost, tripFit } from './prices.ts';
import { forkTrip, publicDoc } from './trip-ops.ts';
import type { Stop, Trip } from './types.ts';

const stop = (id: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title: id,
  kind: 'place',
  location: { lat: 45, lng: 15 },
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...extra,
});

const trip = (): Trip => ({
  id: 't1',
  title: 'Test',
  destination: 'Split',
  country: 'Croatia',
  coverEmoji: '🌊',
  startDate: '2026-06-01',
  endDate: '2026-06-02',
  visibility: 'public',
  publishedAt: '2026-07-01',
  authorId: 'ana',
  members: [
    { userId: 'ana', role: 'owner' },
    { userId: 'ben', role: 'editor' },
  ],
  days: [
    {
      id: 'd1',
      date: '2026-06-01',
      stops: [
        stop('museum', { cost: { lowCents: 1500, currency: 'EUR', per: 'person' } }),
        stop('kayak', { booking: { status: 'booked', priceCents: 12000, currency: 'EUR', paidById: 'ana' } }),
        stop('taxi', { kind: 'transit', cost: { lowCents: 2000, highCents: 3000, currency: 'EUR', per: 'group' } }),
      ],
    },
    { id: 'd2', date: '2026-06-02', stops: [stop('beach')] },
  ],
  votes: [],
  expenses: [],
});

test('members see what they paid, split between those who went', () => {
  const t = trip();
  const p = stopPrice(t, t.days[0].stops[1], 'member');
  assert.deepEqual(p, { cost: { lowCents: 6000, currency: 'EUR', per: 'person' }, source: 'paid' });
});

test('the public never sees paid prices unless the author shares them', () => {
  const t = trip();
  assert.equal(stopPrice(t, t.days[0].stops[1], 'public'), undefined);
  const doc = publicDoc(t);
  assert.equal(doc.days[0].stops[1].paid, undefined);
  assert.equal(doc.days[0].stops[1].booking.priceCents, undefined);

  // Only the author can turn sharing on.
  assert.equal(setSharePaid(t, true, 'ben').sharePaid, undefined);
  const shared = publicDoc(setSharePaid(t, true, 'ana'));
  assert.deepEqual(shared.days[0].stops[1].paid, { lowCents: 6000, currency: 'EUR', per: 'person' });
  assert.equal(shared.days[0].stops[1].booking.priceCents, undefined);
});

test('group estimates are split per person and totals are ranges', () => {
  const t = trip();
  const day = dayCost(t, 0, 'member');
  assert.deepEqual(day.totals, [{ currency: 'EUR', lowCents: 1500 + 6000 + 1000, highCents: 1500 + 6000 + 1500 }]);
  assert.equal(formatTotal(day), '€85–90');
  const all = tripCost(t, 'public');
  assert.equal(all.estimated, 2);
  assert.equal(all.unpriced, 2);
});

test('travel costs between stops add to day totals', () => {
  const t = trip();
  const day = dayCost(t, 1, 'public', [{ lowCents: 400, currency: 'EUR', per: 'person' }]);
  assert.equal(formatTotal(day), '€4');
});

test('other currencies are converted into the trip’s at the approximate rate', () => {
  const t = setStopCost(trip(), 'beach', { lowCents: 1000, currency: 'USD', per: 'person' });
  const total = tripCost(t, 'public');
  assert.deepEqual(total.converted, ['USD']);
  assert.equal(total.totals.length, 1);
  assert.equal(formatTotal(total), '€30–40');
  // A currency with no rate stays apart rather than being guessed.
  const odd = setStopCost(trip(), 'beach', { lowCents: 1000, currency: 'XYZ', per: 'person' });
  assert.equal(tripCost(odd, 'public').totals.length, 2);
});

test('totals split into flights, stays, food and things to do, and getting around', () => {
  const t = setStopCost(trip(), 'beach', { lowCents: 30000, currency: 'EUR', per: 'person' });
  t.days[1].stops[0].kind = 'flight';
  const c = tripCost(t, 'member');
  assert.equal(c.byCategory.flights?.lowCents, 30000);
  assert.equal(c.byCategory.doing?.lowCents, 1500 + 6000);
  assert.equal(c.byCategory.around?.lowCents, 1000);
});

test('bad costs are dropped', () => {
  assert.equal(cleanCost({ lowCents: -1, currency: 'EUR', per: 'person' }), undefined);
  assert.equal(cleanCost({ lowCents: 100, currency: 'euro', per: 'person' }), undefined);
  assert.equal(cleanCost({ lowCents: 100, currency: 'EUR', per: 'everyone' }), undefined);
  assert.deepEqual(cleanCost({ lowCents: 100, highCents: 50, currency: 'EUR', per: 'person', x: 1 }), { lowCents: 100, currency: 'EUR', per: 'person' });
  assert.equal(formatCost({ lowCents: 0, currency: 'EUR' }), 'Free');
});

test('a fork keeps estimates, turns shared paid prices into estimates, and drops the author’s choices', () => {
  const src = publicDoc(setSharePaid({ ...trip(), suitedFor: ['couples'] }, true, 'ana'));
  const full = { ...trip(), ...src, suitedFor: ['couples' as const], sharePaid: true };
  const copy = forkTrip(full, 'f1', 'cy');
  assert.equal(copy.sharePaid, undefined);
  assert.equal(copy.suitedFor, undefined);
  assert.deepEqual(copy.days[0].stops[0].cost, { lowCents: 1500, currency: 'EUR', per: 'person' });
  assert.deepEqual(copy.days[0].stops[1].cost, { lowCents: 6000, currency: 'EUR', per: 'person' });
  assert.equal(copy.days[0].stops[1].paid, undefined);
});

test('pace and walking', () => {
  const fit = tripFit(trip(), 'public');
  assert.equal(fit.pace, 'Relaxed');
  assert.equal(fit.walkKmPerDay, 0);
});

test('a priced journey stop is not counted again as travel', () => {
  const t: Trip = {
    ...trip(),
    days: [
      {
        id: 'd1',
        date: '2026-06-01',
        stops: [
          stop('hotel', { kind: 'lodging', location: { lat: 44.8, lng: 20.4 } }),
          stop('drive', { kind: 'transit', title: 'Drive to Loznica', location: { lat: 44.53, lng: 19.22 }, startTime: '12:00' }),
        ],
      },
    ],
  };
  const unpriced = travelCosts(t, 'public')(0);
  assert.ok(unpriced && unpriced.lowCents > 0, 'an unpriced drive gets a travel estimate');
  const priced = setStopCost(t, 'drive', { lowCents: 2000, currency: 'EUR', per: 'group' });
  assert.equal(travelCosts(priced, 'public')(0), undefined);
  const total = dayCost(priced, 0, 'public', [travelCosts(priced, 'public')(0)]);
  assert.deepEqual(total.totals, [{ currency: 'EUR', lowCents: 1000, highCents: 1000 }]);
});

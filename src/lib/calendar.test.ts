import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMonths, daysBetween, monthGrid, rangeDays, tapRange } from './calendar.ts';

test('month grid starts on Sunday and pads to full weeks', () => {
  // June 1, 2027 is a Tuesday.
  const weeks = monthGrid('2027-06');
  assert.deepEqual(weeks[0].slice(0, 3), [null, null, '2027-06-01']);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks.flat().filter(Boolean).length, 30);
  assert.equal(monthGrid('2028-02').flat().filter(Boolean).length, 29);
});

test('months roll over years', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addMonths('2027-03', 14), '2028-05');
});

test('days between dates', () => {
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
});

test('tapping picks a first then last day, and restarts sensibly', () => {
  let r = tapRange(null, '2027-06-10');
  assert.deepEqual(r, { start: '2027-06-10', end: null });
  r = tapRange(r, '2027-06-14');
  assert.deepEqual(r, { start: '2027-06-10', end: '2027-06-14' });
  assert.equal(rangeDays(r), 5);
  // A full range plus a tap starts a new range.
  assert.deepEqual(tapRange(r, '2027-06-20'), { start: '2027-06-20', end: null });
  // Tapping before the first day moves the first day.
  assert.deepEqual(tapRange({ start: '2027-06-10', end: null }, '2027-06-08'), { start: '2027-06-08', end: null });
  // Same day twice is a one-day trip.
  assert.equal(rangeDays(tapRange({ start: '2027-06-10', end: null }, '2027-06-10')), 1);
});

test('ranges are capped', () => {
  const r = tapRange({ start: '2027-06-01', end: null }, '2027-08-01', 21);
  assert.equal(r.end, '2027-06-21');
  assert.equal(rangeDays(r), 21);
});

test('range labels show the year once, only when needed', async () => {
  const { rangeLabel } = await import('./calendar.ts');
  assert.equal(rangeLabel('2027-02-10', '2027-02-16', '2027-01-01'), 'Wed, Feb 10 – Tue, Feb 16');
  assert.equal(rangeLabel('2027-02-10', '2027-02-16', '2026-12-31'), 'Wed, Feb 10 – Tue, Feb 16, 2027');
});

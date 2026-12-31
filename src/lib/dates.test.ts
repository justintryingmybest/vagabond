import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextOccurrence } from './dates.ts';

test('a past date moves to the next year it is still ahead', () => {
  assert.equal(nextOccurrence('2026-08-28', '2026-12-31'), '2027-08-28');
  assert.equal(nextOccurrence('2024-09-26', '2026-12-31'), '2027-09-26');
  assert.equal(nextOccurrence('2025-12-31', '2026-12-31'), '2026-12-31');
});

test('future dates stay, and Feb 29 falls back in other years', () => {
  assert.equal(nextOccurrence('2027-04-15', '2026-12-31'), '2027-04-15');
  assert.equal(nextOccurrence('2024-02-29', '2026-12-31'), '2027-02-28');
});

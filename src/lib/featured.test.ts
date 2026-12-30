import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goodForLine, rankFeatured, readInterests, type FeaturedEntry } from './featured.ts';

const A: FeaturedEntry = { tripId: 'a', cover: '/trips/a/x.jpg', blurb: '', goodFor: ['outdoors', 'history', 'nightlife'] };
const B: FeaturedEntry = { tripId: 'b', cover: '/trips/b/x.jpg', blurb: '', goodFor: ['history', 'nightlife', 'culinary'] };
const C: FeaturedEntry = { tripId: 'c', cover: '/trips/c/x.jpg', blurb: '', goodFor: ['outdoors', 'museums', 'culinary'] };
const ids = (r: ReturnType<typeof rankFeatured>) => r.map((x) => x.entry.tripId);

test('no interests keeps the default order and shows what each trip is good for', () => {
  const r = rankFeatured([A, B, C], []);
  assert.deepEqual(ids(r), ['a', 'b', 'c']);
  assert.equal(r[0].reason, 'Great for outdoors and history');
  assert.equal(r[0].matched, null);
});

test('interests reorder but never hide trips', () => {
  const r = rankFeatured([A, B, C], ['museums']);
  assert.deepEqual(ids(r), ['c', 'a', 'b']);
  assert.equal(r[0].reason, 'For your love of museums');
  assert.equal(r.length, 3);
});

test('a strength listed first counts for more', () => {
  assert.deepEqual(ids(rankFeatured([A, B, C], ['history'])), ['b', 'a', 'c']);
  assert.equal(rankFeatured([A], ['outdoors'])[0].reason, 'For your love of the outdoors');
  // The real list: Germany leads for history even though Croatia is first by default.
  assert.deepEqual(ids(rankFeatured([A, { ...B, goodFor: ['history', 'nightlife', 'culinary', 'outdoors'] }], ['history'])), ['b', 'a']);
});

test('the reason names the trip’s strongest matching interest', () => {
  const r = rankFeatured([B], ['culinary', 'nightlife']);
  assert.equal(r[0].reason, 'For your love of nightlife');
});

test('stored picks are checked', () => {
  assert.equal(readInterests(null), null);
  assert.equal(readInterests('not json'), null);
  assert.equal(readInterests('{"a":1}'), null);
  assert.deepEqual(readInterests('["history","<script>","history",3,"art"]'), ['history', 'art']);
  assert.deepEqual(readInterests('[]'), []);
});

test('good-for line with nothing listed', () => {
  assert.equal(goodForLine({ ...A, goodFor: [] }), 'A favorite trip');
});

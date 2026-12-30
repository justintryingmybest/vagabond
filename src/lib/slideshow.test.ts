import assert from 'node:assert/strict';
import { test } from 'node:test';

import { slideshowPhotos } from './slideshow.ts';

test('cover first, no repeats, capped', () => {
  assert.deepEqual(slideshowPhotos('/b', ['/a', '/b', '/c']), ['/b', '/a', '/c']);
  assert.deepEqual(slideshowPhotos(null, ['/a', '/a']), ['/a']);
  assert.deepEqual(slideshowPhotos('/x', ['/a', '/b', '/c'], 2), ['/x', '/a']);
  assert.deepEqual(slideshowPhotos(null, []), []);
});

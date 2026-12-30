import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoSrc, tripPhotos } from './photos.ts';

test('photoSrc allows only photos that ship with the site', () => {
  assert.equal(photoSrc('/trips/croatia/split-kayaks.jpg', ''), '/trips/croatia/split-kayaks.jpg');
  assert.equal(photoSrc('/trips/croatia/split-kayaks.jpg', 'https://tripfork.app'), 'https://tripfork.app/trips/croatia/split-kayaks.jpg');
  for (const bad of [
    'https://evil.example/pixel.gif',
    'javascript:alert(1)',
    '/trips/../secrets.jpg',
    '//evil.example/a.jpg',
    '/trips/croatia/a.svg',
    '/trips/Croatia/A.jpg',
    42,
    null,
  ]) {
    assert.equal(photoSrc(bad, ''), null, String(bad));
  }
});

test('tripPhotos lists photos in trip order and skips bad ones', () => {
  const days = [
    { id: 'd1', date: '2026-09-01', stops: [{ id: 'a', photos: ['/trips/x/1.jpg', 'https://bad.example/2.jpg'] }, { id: 'b' }] },
    { id: 'd2', date: '2026-09-02', stops: [{ id: 'c', photos: ['/trips/x/3.jpg'] }] },
  ] as never;
  assert.deepEqual(tripPhotos({ days }, ''), [
    { stopId: 'a', src: '/trips/x/1.jpg' },
    { stopId: 'c', src: '/trips/x/3.jpg' },
  ]);
});

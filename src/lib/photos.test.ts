import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPhotoRef, photoSrc, tripPhotos, uploadPath, uploadRef } from './photos.ts';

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
    { stopId: 'a', src: '/trips/x/1.jpg', ref: '/trips/x/1.jpg' },
    { stopId: 'c', src: '/trips/x/3.jpg', ref: '/trips/x/3.jpg' },
  ]);
});

test('tripPhotos includes uploaded photos when given the bucket address', () => {
  const base = 'https://abc.supabase.co/storage/v1/object/public/stop-photos/';
  const ref = `upload/${'0b6f8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b'}/${'9f8e7d6c-5b4a-4321-8fed-cba987654321'}.jpg`;
  const days = [{ id: 'd1', date: '2026-09-01', stops: [{ id: 'a', photos: [ref] }] }] as never;
  assert.deepEqual(tripPhotos({ days }, ''), []);
  assert.equal(tripPhotos({ days }, '', base)[0].ref, ref);
});

const U1 = '0b6f8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const U2 = '9f8e7d6c-5b4a-4321-8fed-cba987654321';

test('uploaded photos load only from our own bucket, only in the exact form', () => {
  const base = 'https://abc.supabase.co/storage/v1/object/public/stop-photos/';
  assert.equal(photoSrc(`upload/${U1}/${U2}.jpg`, '', base), `${base}${U1}/${U2}.jpg`);
  assert.equal(photoSrc(`upload/${U1}/${U2}.jpg`, ''), null, 'no bucket configured');
  assert.equal(photoSrc(`upload/${U1}/${U2}.jpg`, '', 'http://abc/'), null, 'not https');
  for (const bad of [`upload/${U1}/../${U2}.jpg`, `upload/${U1}/${U2}.png`, `upload/${U1.toUpperCase()}/${U2}.jpg`, `upload/x/${U2}.jpg`, ` upload/${U1}/${U2}.jpg`]) {
    assert.equal(photoSrc(bad, '', base), null, bad);
    assert.equal(isPhotoRef(bad), false, bad);
  }
  assert.equal(uploadPath(`upload/${U1}/${U2}.jpg`), `${U1}/${U2}.jpg`);
  assert.equal(uploadRef(`${U1}/${U2}.jpg`), `upload/${U1}/${U2}.jpg`);
  assert.equal(isPhotoRef('/trips/x/1.jpg'), true);
});

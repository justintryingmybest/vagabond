import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hasNoMetadata, NotCleanableJpeg, stripJpegMetadata } from './jpeg-clean.ts';

const seg = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

const APP0 = seg(0xe0, ascii('JFIF\0'));
const EXIF = seg(0xe1, [...ascii('Exif\0\0'), ...ascii('GPSLatitude 45.8150 N GPSLongitude 15.9819 E iPhone 15 Pro')]);
const XMP = seg(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>photoshop:City Zagreb</x:xmpmeta>'));
const ICC = seg(0xe2, ascii('ICC_PROFILE\0profile'));
const COM = seg(0xfe, ascii('taken at home'));
const DQT = seg(0xdb, [0, 1, 2, 3]);
const SOF = seg(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const DHT = seg(0xc4, [0, 1, 2]);
const SOS = seg(0xda, [1, 1, 0, 0, 0x3f, 0]);
const SCAN = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
const EOI = [0xff, 0xd9];

const jpeg = (...parts: number[][]) => Uint8Array.from([0xff, 0xd8, ...parts.flat()]);
const text = (b: Uint8Array) => Buffer.from(b).toString('latin1');

test('removes EXIF (GPS), XMP, ICC and comments, keeps the picture', () => {
  const dirty = jpeg(APP0, EXIF, XMP, ICC, COM, DQT, SOF, DHT, SOS, SCAN, EOI, ascii('trailing GPS junk'));
  const clean = stripJpegMetadata(dirty);
  assert.deepEqual([...clean], [0xff, 0xd8, ...APP0, ...DQT, ...SOF, ...DHT, ...SOS, ...SCAN, ...EOI]);
  for (const word of ['GPS', 'Exif', 'iPhone', 'Zagreb', 'ICC', 'home']) assert.ok(!text(clean).includes(word), word);
  assert.ok(hasNoMetadata(clean));
  assert.ok(!hasNoMetadata(dirty));
});

test('metadata between scans (progressive) is caught by the final check', () => {
  const dirty = jpeg(DQT, SOF, DHT, SOS, SCAN, EXIF, SOS, SCAN, EOI);
  assert.ok(!hasNoMetadata(stripJpegMetadata(dirty)));
  assert.ok(hasNoMetadata(stripJpegMetadata(jpeg(DQT, SOF, DHT, SOS, SCAN, DHT, SOS, SCAN, EOI))));
});

test('fill bytes before markers are fine', () => {
  const b = Uint8Array.from([0xff, 0xd8, 0xff, ...EXIF, ...DQT, ...SOF, ...SOS, ...SCAN, ...EOI]);
  assert.ok(hasNoMetadata(stripJpegMetadata(b)));
});

test('refuses anything that is not a whole JPEG', () => {
  for (const bad of [
    Uint8Array.from(ascii('\x89PNG\r\n')),
    Uint8Array.from([]),
    jpeg(APP0, DQT), // no image data
    jpeg(DQT, SOF, EOI),
    jpeg([0xff, 0xe1, 0xff, 0xff, 1, 2]), // length past the end
    jpeg(DQT, SOF, SOS, SCAN), // no end of image
  ]) {
    assert.throws(() => stripJpegMetadata(bad), NotCleanableJpeg);
  }
});

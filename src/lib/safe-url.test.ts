import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkHost, safeUrl } from './safe-url.ts';

test('keeps ordinary https links', () => {
  assert.equal(safeUrl('https://www.viator.com/tours/123?x=1#top'), 'https://www.viator.com/tours/123?x=1#top');
  assert.equal(safeUrl('  https://airbnb.com '), 'https://airbnb.com/');
});

const bad = [
  'javascript:alert(1)',
  'JaVaScRiPt:alert(document.cookie)',
  ' javascript:alert(1)',
  'java\tscript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'vbscript:msgbox(1)',
  'http://example.com',
  'file:///etc/passwd',
  'tripfork://join/abc',
  '//evil.com',
  'https://user:pass@evil.com',
  'https://evil.com@bank.com',
  'https://localhost/',
  'https://evil.com/"><script>alert(1)</script>',
  'https://evil.com/<img src=x onerror=alert(1)>',
  "'; drop table trips; --",
  '',
  null,
  undefined,
  'https://a.com/' + 'x'.repeat(2100),
];

test('rejects unsafe links', () => {
  for (const b of bad) assert.equal(safeUrl(b as string), null, String(b));
});

test('shows the host', () => {
  assert.equal(linkHost('https://www.viator.com/x'), 'viator.com');
});

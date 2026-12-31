import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nativeFacts, readJpegFacts } from './exif.ts';
import { leadingDate, leadingTime, trailingTime, parseCalendar, parseImport, parseItinerary } from './import-text.ts';
import { addPhotos, draftFromText, draftProblem, draftToTrip, findCity, PIN_GRID, shiftDraft } from './import-trip.ts';

/** A tiny JPEG with an EXIF block holding a capture time and, optionally, a GPS position (big-endian TIFF). */
function jpegWithExif(when: string, gps?: { lat: number; lng: number }): Uint8Array {
  const out: number[] = [];
  const u16 = (n: number) => out.push((n >> 8) & 255, n & 255);
  const u32 = (n: number) => out.push((n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
  const tiff: number[] = [];
  const t16 = (n: number) => tiff.push((n >> 8) & 255, n & 255);
  const t32 = (n: number) => tiff.push((n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
  // Layout: header(8) | IFD0 at 8 | EXIF IFD | GPS IFD | data
  const ifd0Count = gps ? 2 : 1;
  const ifd0Size = 2 + ifd0Count * 12 + 4;
  const exifAt = 8 + ifd0Size;
  const exifSize = 2 + 12 + 4;
  const gpsAt = exifAt + exifSize;
  const gpsSize = gps ? 2 + 4 * 12 + 4 : 0;
  const dataAt = gpsAt + gpsSize;
  const dateAt = dataAt;
  const latAt = dateAt + 20;
  const lngAt = latAt + 24;
  tiff.push(0x4d, 0x4d); t16(42); t32(8);
  t16(ifd0Count);
  t16(0x8769); t16(4); t32(1); t32(exifAt);
  if (gps) { t16(0x8825); t16(4); t32(1); t32(gpsAt); }
  t32(0);
  t16(1); t16(0x9003); t16(2); t32(20); t32(dateAt); t32(0);
  if (gps) {
    t16(4);
    t16(1); t16(2); t32(2); tiff.push(gps.lat < 0 ? 83 : 78, 0, 0, 0);
    t16(2); t16(5); t32(3); t32(latAt);
    t16(3); t16(2); t32(2); tiff.push(gps.lng < 0 ? 87 : 69, 0, 0, 0);
    t16(4); t16(5); t32(3); t32(lngAt);
    t32(0);
  }
  for (const c of when.padEnd(19, ' ')) tiff.push(c.charCodeAt(0));
  tiff.push(0);
  const dms = (v: number) => {
    v = Math.abs(v);
    const d = Math.floor(v); const m = Math.floor((v - d) * 60); const s = Math.round(((v - d) * 60 - m) * 60 * 100);
    t32(d); t32(1); t32(m); t32(1); t32(s); t32(100);
  };
  if (gps) { dms(gps.lat); dms(gps.lng); }
  out.push(0xff, 0xd8, 0xff, 0xe1);
  u16(2 + 6 + tiff.length);
  for (const c of 'Exif') out.push(c.charCodeAt(0));
  out.push(0, 0, ...tiff, 0xff, 0xd9);
  void u32;
  return new Uint8Array(out);
}

test('reads capture time and position from a JPEG', () => {
  const f = readJpegFacts(jpegWithExif('2024:06:03 14:22:05', { lat: 43.5081, lng: -16.4402 }));
  assert.equal(f.takenAt, '2024-06-03T14:22');
  assert.ok(Math.abs(f.gps!.lat - 43.5081) < 0.001);
  assert.ok(Math.abs(f.gps!.lng + 16.4402) < 0.001);
});

test('works without a position, and never throws on junk', () => {
  assert.deepEqual(readJpegFacts(jpegWithExif('2024:06:03 09:05:00')), { takenAt: '2024-06-03T09:05' });
  assert.deepEqual(readJpegFacts(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2])), {});
  assert.deepEqual(readJpegFacts(new Uint8Array(10)), {});
});

test('reads the EXIF object the native picker gives', () => {
  const ios = nativeFacts({ DateTimeOriginal: '2023:09:30 18:01:00', '{GPS}': { Latitude: 48.1, LatitudeRef: 'N', Longitude: 11.5, LongitudeRef: 'E' } });
  assert.deepEqual(ios, { takenAt: '2023-09-30T18:01', gps: { lat: 48.1, lng: 11.5 } });
  const android = nativeFacts({ DateTimeOriginal: '2023:09:30 18:01:00', GPSLatitude: 33.9, GPSLatitudeRef: 'S', GPSLongitude: 18.4, GPSLongitudeRef: 'E' });
  assert.deepEqual(android.gps, { lat: -33.9, lng: 18.4 });
  assert.deepEqual(nativeFacts({ GPSLatitude: 0, GPSLongitude: 0 }), {});
});

test('dates and times at the start of a line', () => {
  assert.deepEqual(leadingDate('2024-06-03 Split')?.date, { y: 2024, m: 6, d: 3 });
  assert.deepEqual(leadingDate('Tuesday, June 4th')?.date, { y: undefined, m: 6, d: 4 });
  assert.deepEqual(leadingDate('4 June 2024: Hvar')?.date, { y: 2024, m: 6, d: 4 });
  assert.deepEqual(leadingDate('6/5/24 – Krka')?.date, { y: 2024, m: 6, d: 5 });
  assert.deepEqual(leadingDate('5.6.2024 Krka')?.date, { y: 2024, m: 6, d: 5 });
  assert.equal(leadingDate('10.05 Breakfast'), null);
  assert.equal(leadingTime('9:30 Walk the walls')?.time, '09:30');
  assert.equal(leadingTime('7pm dinner')?.time, '19:00');
  assert.equal(leadingTime('12am snack')?.time, '00:00');
  assert.equal(leadingTime('10:00-12:00 Museum')?.rest.trim(), 'Museum');
  assert.equal(leadingTime('3 museums'), null);
  assert.equal(trailingTime('Dinner at 7pm')?.time, '19:00');
  assert.equal(trailingTime('Dinner at 7pm')?.rest, 'Dinner');
  assert.equal(trailingTime('Visit 3 museums'), null);
  assert.equal(trailingTime('Ferry (8:15)')?.time, '08:15');
});

const NOTES = `Croatia 2024

Day 1 - June 3: Split
- 9:30 Walk Diocletian's Palace
- 13:00 Lunch at Konoba Matejuska
    get the black risotto
- Sunset at Marjan hill

Day 2: Hvar
* Catamaran from Split to Hvar 8:00
* Hike to Fortica
* 20:00 Dinner at Gariful

Day 4
- UA 123 SPU → EWR`;

test('reads a typical notes-app itinerary', () => {
  const p = parseItinerary(NOTES);
  assert.equal(p.title, 'Croatia 2024');
  assert.equal(p.days.length, 3);
  assert.deepEqual(p.days.map((d) => d.number), [1, 2, 4]);
  assert.equal(p.days[0].title, 'Split');
  assert.deepEqual(p.days[0].stops.map((s) => [s.time, s.kind]), [['09:30', 'place'], ['13:00', 'food'], [undefined, 'place']]);
  assert.equal(p.days[0].stops[1].notes, 'get the black risotto');
  assert.equal(p.days[1].stops[0].kind, 'transit');
  assert.equal(p.days[1].stops[0].time, '08:00');
  assert.equal(p.days[1].stops[0].title, 'Catamaran from Split to Hvar');
  assert.deepEqual(p.days[2].stops[0].flight, { from: 'SPU', to: 'EWR', number: 'UA123' });
});

test('lays the text out on dates and places', () => {
  const d = draftFromText(parseItinerary(NOTES), { today: '2026-12-31' });
  assert.deepEqual(d.days.map((x) => x.date), ['2024-06-03', '2024-06-04', '2024-06-06']);
  assert.equal(d.destination, 'Split');
  assert.equal(d.country, 'Croatia');
  assert.ok(d.center);
  assert.equal(draftProblem(d), null);
  let n = 0;
  const trip = draftToTrip(d, {}, () => `id${++n}`);
  // The empty day 3 is filled in.
  assert.deepEqual(trip.days.map((x) => x.date), ['2024-06-03', '2024-06-04', '2024-06-05', '2024-06-06']);
  assert.equal(trip.startDate, '2024-06-03');
  assert.equal(trip.endDate, '2024-06-06');
  assert.equal(trip.visibility, 'private');
  assert.equal(trip.days[3].stops[0].flight?.to, 'EWR');
  assert.match(trip.days[3].stops[0].title, /^Flight Split \(SPU\) to .+ \(EWR\)$/);
  assert.equal(trip.days[3].stops[0].notes, 'Flight UA123.');
  // The flight home is pinned at Split's airport, not Newark.
  assert.ok(Math.abs(trip.days[3].stops[0].location.lat - 43.539) < 0.01);
  // Stops without a place of their own don't stack on one pin.
  const spots = trip.days[0].stops.map((s) => `${s.location.lat},${s.location.lng}`);
  assert.equal(new Set(spots).size, spots.length);
});

test('dates without a year are the latest past one', () => {
  const d = draftFromText(parseItinerary('Dec 30\n- Fireworks in Sydney\nJan 2\n- Bondi beach'), { today: '2026-12-31' });
  assert.deepEqual(d.days.map((x) => x.date), ['2026-12-30', '2027-01-02']);
});

test('numbered days follow the start date, and can be moved', () => {
  const d = draftFromText(parseItinerary('Day 1\n- Louvre in Paris\nDay 2\n- Versailles tour'), { today: '2026-12-31', startDate: '2025-05-01' });
  assert.deepEqual(d.days.map((x) => x.date), ['2025-05-01', '2025-05-02']);
  assert.deepEqual(shiftDraft(d, '2025-07-10').days.map((x) => x.date), ['2025-07-10', '2025-07-11']);
});

test('without any dates, the draft asks for the first day', () => {
  const d = draftFromText(parseItinerary('Day 1\n- Alfama in Lisbon\nDay 2\n- Sintra tour'), { today: '2026-12-31' });
  assert.equal(d.datesUnknown, true);
  assert.match(draftProblem(d)!, /Pick the day/);
  const picked = shiftDraft(d, '2025-05-01');
  assert.equal(picked.datesUnknown, undefined);
  assert.deepEqual(picked.days.map((x) => x.date), ['2025-05-01', '2025-05-02']);
  assert.equal(draftProblem(picked), null);
  // Picking today itself counts too.
  assert.equal(shiftDraft(d, d.days[0].date).datesUnknown, undefined);
  // Dated photos settle it.
  const withPhotos = addPhotos(d, [{ id: 'x', takenAt: '2024-09-10T11:00' }], { usePlaces: true, today: '2026-12-31' });
  assert.equal(withPhotos.datesUnknown, undefined);
  assert.equal(withPhotos.days[0].date, '2024-09-10');
  assert.deepEqual(withPhotos.days[0].stops[0].photoIds, ['x']);
  // Photos with no dates at all don't.
  const undated = addPhotos({ title: 'My trip', destination: '', country: '', days: [] }, [{ id: 'y' }], { usePlaces: true, today: '2026-12-31' });
  assert.equal(undated.datesUnknown, true);
  // Dated text never asks.
  assert.equal(draftFromText(parseItinerary(NOTES), { today: '2026-12-31' }).datesUnknown, undefined);
});

test('ambiguous city names only count when capitalized', () => {
  assert.equal(findCity('Ferry to Split')?.city, 'Split');
  assert.equal(findCity('we split the bill'), undefined);
  assert.equal(findCity('Dinner in Munich')?.country, 'Germany');
  assert.equal(findCity('Louvre in Paris')?.city, 'Paris');
  // London sits between its airports, not at Gatwick.
  const london = findCity('Tower of London')!.location;
  assert.ok(london.lat > 51.2 && london.lat < 51.5);
});

test('reads calendar files, with places', () => {
  const ics = [
    'BEGIN:VCALENDAR', 'X-WR-CALNAME:Lisbon long weekend',
    'BEGIN:VEVENT', 'DTSTART:20250412T193000', 'SUMMARY:Dinner at Cervejaria Ramiro', 'LOCATION:Lisbon\\, Portugal', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20250412', 'SUMMARY:Check in hotel', 'GEO:38.71;-9.14', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20250413T100000Z', 'SUMMARY:Sintra tour', 'DESCRIPTION:Meet at the\\n station', 'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const p = parseImport(ics);
  assert.equal(p.title, 'Lisbon long weekend');
  assert.equal(p.days.length, 2);
  assert.deepEqual(p.days[0].stops.map((s) => s.kind), ['lodging', 'food']);
  assert.deepEqual(p.days[0].stops[0].where, { lat: 38.71, lng: -9.14 });
  assert.equal(p.days[1].stops[0].notes, 'Meet at the station');
  const d = draftFromText(p, { today: '2026-12-31' });
  assert.equal(d.destination, 'Lisbon');
  assert.equal(d.country, 'Portugal');
  assert.equal(parseCalendar('BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:no date\nEND:VEVENT').days.length, 0);
});

test('untrusted text is cleaned and capped', () => {
  const p = parseItinerary(`- ${'x'.repeat(500)}\u0000\u202e\n${'- stop\n'.repeat(400)}`);
  assert.ok(p.days[0].stops[0].title.length <= 120);
  assert.ok(!/[\u0000\u202e]/.test(p.days[0].stops[0].title));
  assert.equal(p.days[0].stops.length, 200);
  assert.ok(p.dropped > 0);
});

const shots = [
  { id: 'a', takenAt: '2024-06-03T10:00', gps: { lat: 43.5081, lng: 16.4402 } },
  { id: 'b', takenAt: '2024-06-03T10:20', gps: { lat: 43.5085, lng: 16.4405 } },
  { id: 'c', takenAt: '2024-06-03T15:00', gps: { lat: 43.5101, lng: 16.4202 } },
  { id: 'd', takenAt: '2024-06-04T19:00' },
  { id: 'e' },
];

test('builds a trip from photos alone', () => {
  const d = addPhotos({ title: 'My trip', destination: '', country: '', days: [] }, shots, { usePlaces: true, today: '2026-12-31' });
  assert.equal(d.destination, 'Split');
  assert.equal(d.country, 'Croatia');
  assert.equal(d.title, 'Split trip');
  assert.deepEqual(d.days.map((x) => x.date), ['2024-06-03', '2024-06-04']);
  assert.deepEqual(d.days[0].stops.map((s) => s.photoIds), [['a', 'b'], ['c']]);
  assert.equal(d.days[0].stops[0].title, 'Morning in Split');
  // Positions are rounded before they place a pin.
  const spot = d.days[0].stops[0].spot!;
  assert.ok(Math.abs(spot.lat / PIN_GRID - Math.round(spot.lat / PIN_GRID)) < 1e-6);
  assert.deepEqual(d.days[1].stops.map((s) => s.photoIds), [['d'], ['e']]);
  assert.equal(d.days[1].stops[1].title, 'More photos');
});

test('photo positions can be switched off', () => {
  const d = addPhotos({ title: 'My trip', destination: '', country: '', days: [] }, shots, { usePlaces: false, today: '2026-12-31' });
  assert.ok(d.days.every((x) => x.stops.every((s) => !s.spot)));
  assert.equal(d.center, undefined);
  assert.match(draftProblem(d)!, /Pick where/);
});

test('photos join the pasted plan on their day', () => {
  const base = draftFromText(parseItinerary(NOTES), { today: '2026-12-31' });
  const d = addPhotos(base, shots, { usePlaces: false, today: '2026-12-31' });
  // 10:00 and 10:20 go with the 9:30 palace walk, 15:00 with the 13:00 lunch.
  assert.deepEqual(d.days[0].stops.map((s) => s.photoIds), [['a', 'b'], ['c'], []]);
  // June 4 has stops; the 19:00 photo joins the last stop before it.
  assert.deepEqual(d.days[1].stops.map((s) => s.photoIds), [['d'], [], []]);
  let n = 0;
  const trip = draftToTrip(d, { a: '/trips/x/a.jpg', c: '/trips/x/c.jpg' }, () => `id${++n}`);
  assert.deepEqual(trip.days[0].stops[0].photos, ['/trips/x/a.jpg']);
  assert.deepEqual(trip.days[0].stops[1].photos, ['/trips/x/c.jpg']);
  assert.equal(trip.days[0].stops[2].photos, undefined);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { croatiaTrip } from '../data/examples/croatia.ts';
import { anchorWarnings, datesAround, isLockedDay } from './anchor.ts';
import { flightStop, tripCenter } from './flights.ts';
import { proposeItineraries } from './propose.ts';
import { forkTrip, fromRow, privateDoc, publicDoc, swapDays } from './trip-ops.ts';
import type { Stop, Trip, TripAnchor } from './types.ts';
import { weatherTips } from './weather-advice.ts';

const weddingDay = (t: Trip) => t.days.find((d) => d.stops.some((s) => s.anchorId === t.anchor?.id && s.title === t.anchor?.title));

test('forking Croatia onto your own wedding date moves the whole trip around it', () => {
  const f = forkTrip(croatiaTrip, 'f1', 'me', { anchorDate: '2027-06-12', anchorTitle: 'Sam and Alex’s wedding' });
  assert.equal(f.anchor?.date, '2027-06-12');
  assert.equal(f.anchor?.title, 'Sam and Alex’s wedding');
  // The wedding was day 3 (Aug 30, starting Aug 28), so the trip starts two days before.
  assert.equal(f.startDate, '2027-06-10');
  assert.equal(f.days.length, croatiaTrip.days.length);
  assert.equal(weddingDay(f)?.date, '2027-06-12');
  // Only the main event stop takes the new name; the welcome party keeps its own.
  assert.equal(f.days[1].stops.find((s) => s.anchorId)?.title, 'Wedding welcome party');
});

test('skipping the flight-out day keeps the wedding on your date', () => {
  const f = forkTrip(croatiaTrip, 'f2', 'me', { anchorDate: '2027-06-12', dropDayIds: ['hr1'] });
  assert.equal(f.days.length, croatiaTrip.days.length - 1);
  assert.equal(f.startDate, '2027-06-11');
  assert.equal(f.days.find((d) => d.id === 'hr3')?.date, '2027-06-12');
});

test('skipping the wedding day itself plans without the wedding', () => {
  const f = forkTrip(croatiaTrip, 'f3', 'me', { startDate: '2027-06-01', dropDayIds: ['hr3'] });
  assert.equal(f.anchor, undefined);
  assert.equal(f.days.some(isLockedDay), false);
  assert.equal(f.startDate, '2027-06-01');
});

test('forking Croatia without the wedding leaves no locked stops', () => {
  const f = forkTrip(croatiaTrip, 'f4', 'me', { startDate: '2027-07-01', dropAnchor: true, dropDayIds: ['hr3'] });
  assert.equal(f.anchor, undefined);
  assert.equal(f.days.some(isLockedDay), false);
  assert.equal(f.days.flatMap((d) => d.stops).some((s) => /wedding/i.test(s.title)), false);
  assert.equal(f.startDate, '2027-07-01');
  assert.equal(f.days.length, croatiaTrip.days.length - 1);
});

test('a plain date change still moves the event with the trip', () => {
  const f = forkTrip(croatiaTrip, 'f5', 'me', { startDate: '2027-08-27' });
  assert.equal(f.anchor?.date, '2027-08-29');
  assert.equal(weddingDay(f)?.date, '2027-08-29');
});

const s = (id: string, extra: Partial<Stop> = {}): Stop => ({
  id,
  title: id,
  kind: 'place',
  location: { lat: 0, lng: 0 },
  tags: ['outdoors'],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...extra,
});

test('weather never swaps the event day, in either direction', () => {
  const days = [
    { id: 'd1', date: '2027-06-11', stops: [s('hike')] },
    { id: 'd2', date: '2027-06-12', stops: [s('wedding', { anchorId: 'w', tags: [] })] },
    { id: 'd3', date: '2027-06-13', stops: [s('garden', { anchorId: 'w' })] },
  ];
  const tips = weatherTips(days, [
    { date: '2027-06-11', rainChance: 90, sky: 'rain' },
    { date: '2027-06-12', rainChance: 0, sky: 'clear' },
    { date: '2027-06-13', rainChance: 90, sky: 'rain' },
  ]);
  assert.equal(tips.some((t) => t.kind === 'swap'), false);
  assert.deepEqual(tips.map((t) => t.dayId), ['d1', 'd3']);
});

test('swapping days refuses to move the event', () => {
  const t = swapDays(croatiaTrip, 'hr3', 'hr5');
  assert.equal(t, croatiaTrip);
});

const base: Trip = {
  id: 't',
  title: 'Wedding trip',
  destination: 'Lake Como',
  country: 'Italy',
  coverEmoji: '💍',
  startDate: '2027-06-10',
  endDate: '2027-06-14',
  visibility: 'public',
  publishedAt: '2027-07-01',
  authorId: 'a',
  members: [{ userId: 'a', role: 'owner' }],
  votes: [],
  expenses: [],
  anchor: {
    id: 'w',
    kind: 'wedding',
    title: 'Ana and Marko’s wedding',
    date: '2027-06-12',
    startTime: '16:00',
    location: { lat: 45.98541, lng: 9.25735 },
    venue: 'Villa Example',
    area: 'Lake Como, Italy',
    notes: 'Gate code 1234',
  },
  days: [
    { id: 'd1', date: '2027-06-10', stops: [] },
    { id: 'd2', date: '2027-06-11', stops: [] },
    {
      id: 'd3',
      date: '2027-06-12',
      title: 'Ana and Marko’s wedding',
      stops: [
        s('wed', { anchorId: 'w', title: 'Ana and Marko’s wedding', startTime: '16:00', notes: 'Villa Example. Gate code 1234', location: { lat: 45.98541, lng: 9.25735 } }),
      ],
    },
    { id: 'd4', date: '2027-06-13', stops: [] },
    { id: 'd5', date: '2027-06-14', stops: [] },
  ],
};

test('a private event shows only its kind, date and rough area to the public', () => {
  const doc = JSON.stringify(publicDoc(base));
  for (const secret of ['Ana', 'Marko', 'Villa Example', '1234', '45.98541', '9.25735']) assert.equal(doc.includes(secret), false, secret);
  const pub = publicDoc(base);
  assert.equal(pub.anchor?.title, 'Wedding');
  assert.equal(pub.anchor?.date, '2027-06-12');
  assert.equal(pub.anchor?.area, 'Lake Como, Italy');
  assert.deepEqual(pub.days[2].stops[0].location, { lat: 46, lng: 9.3 });
});

test('members get the private event back in full; outsiders do not', () => {
  const row = {
    id: base.id,
    author_id: 'a',
    visibility: base.visibility,
    published_at: '2027-07-01T00:00:00+00:00',
    forked_from_id: null,
    doc: publicDoc(base),
    version: 1,
  };
  const member = fromRow({ ...row, trip_members: [{ user_id: 'a', role: 'owner' }], trip_private: { doc: privateDoc(base) } });
  assert.deepEqual(member.anchor, base.anchor);
  assert.deepEqual(member.days[2], base.days[2]);
  const outsider = fromRow({ ...row, trip_private: null });
  assert.equal(outsider.anchor?.title, 'Wedding');
  assert.equal(outsider.days[2].stops[0].notes, undefined);
});

test('an event marked not private is shared as written', () => {
  const open = { ...base, anchor: { ...base.anchor!, private: false } };
  assert.equal(publicDoc(open).anchor?.venue, 'Villa Example');
});

test('a fork of a private event gets only what the public saw, and can rename it', () => {
  const seen = fromRow({ id: 't', author_id: 'a', visibility: 'public', published_at: null, forked_from_id: null, doc: publicDoc(base), version: 1 });
  const f = forkTrip(seen, 'f', 'me', { anchorDate: '2027-09-04', anchorTitle: 'Our wedding' });
  assert.equal(JSON.stringify(f).includes('Villa Example'), false);
  assert.equal(f.anchor?.title, 'Our wedding');
  assert.equal(f.days[2].stops[0].title, 'Our wedding');
  assert.equal(f.startDate, '2027-09-02');
});

test('warns when your flight lands too late, or close to the start', () => {
  const withFlight = (arriveTime: string, extra: { arrivesNextDay?: boolean } = {}) =>
    ({
      ...base,
      days: base.days.map((d) =>
        d.id === 'd3'
          ? { ...d, stops: [s('fl', { kind: 'flight', startTime: '08:00', location: { lat: 45.63, lng: 8.72 }, flight: { from: 'JFK', to: 'MXP', arriveTime, ...extra } }), ...d.stops] }
          : d,
      ),
    }) as Trip;
  assert.equal(anchorWarnings(withFlight('17:00'))[0]?.kind, 'late');
  // Malpensa is about 45 km from the venue: 45 min by road plus an hour's margin.
  assert.equal(anchorWarnings(withFlight('14:30'))[0]?.kind, 'tight');
  assert.deepEqual(anchorWarnings(withFlight('11:00')), []);
});

test('warns about overlapping stops and an event outside the trip', () => {
  const overlap = structuredClone(base);
  overlap.days[2].stops.push(s('dinner', { startTime: '18:00' }));
  assert.equal(anchorWarnings(overlap)[0]?.kind, 'overlap');
  // Skipping the clashing stop yourself clears it.
  overlap.days[2].stops[1].skippedBy = ['me'];
  assert.deepEqual(anchorWarnings(overlap, 'me'), []);
  assert.equal(anchorWarnings({ ...base, endDate: '2027-06-11', days: base.days.slice(0, 2) })[0]?.kind, 'outside');
});

test('Croatia: the welcome-party and wedding days are locked; the Belgrade flight is the day before', () => {
  assert.deepEqual(croatiaTrip.days.filter(isLockedDay).map((d) => d.id), ['hr2', 'hr3']);
  assert.deepEqual(anchorWarnings(croatiaTrip), []);
});

test('a planned trip grows around the event and fills it from nearby first', () => {
  const anchor: TripAnchor = { id: 'w', kind: 'wedding', title: 'Our wedding', date: '2027-06-12', startTime: '16:00', location: { lat: 0, lng: 0 } };
  const { startDate, dayCount } = datesAround(anchor.date, 2, 1);
  assert.equal(startDate, '2027-06-10');
  assert.equal(dayCount, 4);
  const cand = (id: string, lng: number) => ({ id, title: id, location: { lat: 0, lng }, tags: ['outdoors' as const], kind: 'place' as const, rating: 5 });
  const [p] = proposeItineraries({
    areas: [{ id: 'a', name: 'A', points: [{ lat: -5, lng: -5 }, { lat: -5, lng: 5 }, { lat: 5, lng: 5 }, { lat: 5, lng: -5 }] }],
    startDate,
    dayCount,
    interests: [],
    publishedTrips: [],
    forkCounts: {},
    recentForks: {},
    places: [cand('far', 4), cand('near', 0.1), cand('mid', 1), cand('mid2', 2), cand('farther', 4.5)],
    excursions: [],
    weather: [
      { date: '2027-06-10', rainChance: 0, sky: 'clear' },
      { date: '2027-06-11', rainChance: 0, sky: 'clear' },
      { date: '2027-06-12', rainChance: 95, sky: 'rain' },
      { date: '2027-06-13', rainChance: 0, sky: 'clear' },
    ],
    areaLabel: 'nearby',
    destination: 'Here',
    country: 'There',
    anchor,
  });
  const day = p.days.find((d) => d.date === '2027-06-12')!;
  assert.equal(day.stops.some((x) => x.anchorId === 'w' && x.startTime === '16:00'), true);
  assert.equal(day.stops.length, 2);
  assert.equal(day.stops.find((x) => !x.anchorId)?.title, 'near');
  // Rain on the wedding day doesn't move it.
  assert.equal(p.weatherAdjusted, false);
  assert.match(p.blurb, /Built around your wedding/);
});

test('Croatia onto your own wedding date, with your own flight that lands too late', () => {
  const c = tripCenter(croatiaTrip);
  const fork = (arriveTime: string) =>
    forkTrip(croatiaTrip, 'f', 'me', {
      anchorDate: '2027-06-12',
      addStops: [
        {
          dayId: 'hr3',
          stop: flightStop({ from: 'ORD', to: 'BEG', departTime: '07:00', arriveTime }, 'my-in', 'me', c, { lat: 0, lng: 0 }),
          replaces: ['hr1a', 'hr2a'],
        },
      ],
    });
  const late = fork('12:00');
  assert.equal(late.anchor?.date, '2027-06-12');
  assert.equal(late.days.find((d) => d.stops.some((x) => x.id === 'my-in'))?.date, '2027-06-12');
  const w = anchorWarnings(late);
  assert.equal(w[0]?.kind, 'late');
  assert.match(w[0].message, /12:00, after the wedding starts at 11:00/);
  // Landing at 09:30 leaves about two hours' drive to Loznica plus the margin: tight.
  assert.equal(anchorWarnings(fork('09:30'))[0]?.kind, 'tight');
  // Landing the evening before is fine.
  const early = forkTrip(croatiaTrip, 'f', 'me', {
    anchorDate: '2027-06-12',
    addStops: [{ dayId: 'hr2', stop: flightStop({ from: 'ORD', to: 'BEG', departTime: '07:00', arriveTime: '20:00' }, 'my-in', 'me', c, { lat: 0, lng: 0 }), replaces: ['hr1a', 'hr2a'] }],
  });
  assert.deepEqual(anchorWarnings(early), []);
});

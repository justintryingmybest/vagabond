/**
 * Turns what someone brings from elsewhere (an itinerary they pasted, a
 * calendar file, the photos from their camera roll) into a draft trip they
 * can fix up before it's saved: rename stops, leave some out, set the dates
 * and the place. Once saved it's a private trip like any other, ready to
 * rate, recap and publish.
 *
 * Places come from our own list of cities (src/data/airports.ts), matched by
 * name in the text or by the nearest city to where a photo was taken. No
 * map service is called. Photo positions are read on the device only and
 * rounded (PIN_GRID) before they place a pin, and the traveler can switch
 * them off; the photos themselves are uploaded without any metadata.
 */
import { addDays, isIsoDate } from './dates.ts';
import type { PhotoFacts } from './exif.ts';
import { allAirports, findAirport, nearestAirport, airportKm, type Airport } from './flights.ts';
import { resolveDate, type ParsedItinerary, type RawStop } from './import-text.ts';
import type { Day, FlightInfo, LatLng, Stop, StopKind, Trip } from './types.ts';

/** Most photos one import takes (the photo bucket allows 60 a day per person). */
export const IMPORT_PHOTOS_MAX = 40;
/** Pins from photo positions are snapped to a grid this many degrees wide (about 200 m). */
export const PIN_GRID = 0.002;
/** A new stop starts when photos are this far apart in time... */
const STOP_GAP_MIN = 90;
/** ...or in distance. */
const STOP_GAP_KM = 0.6;
/** Gaps between listed days up to this long are filled with empty days. */
const FILL_GAP_DAYS = 7;

export type ImportPhoto = PhotoFacts & { id: string };

export type DraftStop = {
  key: string;
  title: string;
  kind: StopKind;
  time?: string;
  notes?: string;
  flight?: RawStop['flight'];
  /** Its own position: from the calendar event, a named city, or its photos. */
  spot?: LatLng;
  /** True when `spot` came from photo positions. */
  fromPhotos?: boolean;
  /** Ids of the photos that go with this stop. */
  photoIds: string[];
  /** Unticked stops are left out of the trip. */
  keep: boolean;
};

export type DraftDay = { key: string; date: string; title?: string; spot?: LatLng; stops: DraftStop[] };

export type TripDraft = {
  title: string;
  destination: string;
  country: string;
  /** Where the trip is, for stops with no position of their own. Unset until a place is known or picked. */
  center?: LatLng;
  days: DraftDay[];
  /** Nothing said when the trip was, so the days sit on placeholder dates until the traveler picks the first day. */
  datesUnknown?: boolean;
};

let keySeq = 0;
const key = (p: string) => `${p}${++keySeq}`;

// ---- Finding places by name ----

let cityIndex: Map<string, Airport> | undefined;
/** Words that are city names but usually mean something else in an itinerary. */
const NOT_PLACES = new Set(['split', 'nice', 'mobile', 'reading', 'bath', 'hope', 'orange', 'eagle', 'marathon', 'mission', 'victoria', 'florence']);
const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function cities(): Map<string, Airport> {
  if (!cityIndex) {
    // "Paris (Orly, Val-de-Marne)" is listed under Paris. A city with several
    // airports (London, New York) sits at their middle, closer to the city itself.
    const groups = new Map<string, Airport[]>();
    for (const a of allAirports()) {
      const name = a.city.replace(/\s*\(.*$/, '').trim();
      const k = fold(name);
      if (k.length < 4) continue;
      const g = groups.get(k) ?? [];
      g.push({ ...a, city: name });
      groups.set(k, g);
    }
    cityIndex = new Map();
    for (const [k, g] of groups) {
      const near = g.filter((a) => airportKm(a.location, g[0].location) < 80);
      cityIndex.set(k, near.length > 1 ? { ...g[0], location: average(near.map((a) => a.location)) } : g[0]);
    }
  }
  return cityIndex;
}

/**
 * The first city we know that's named in `text`, matched on whole words.
 * Ambiguous names ("Split", "Nice") only count when capitalized.
 */
export function findCity(text: string): Airport | undefined {
  const words = text.split(/[^\p{L}\p{N}'’.-]+/u).filter(Boolean);
  const index = cities();
  for (let i = 0; i < words.length; i++) {
    for (let n = 3; n >= 1; n--) {
      if (i + n > words.length) continue;
      const phrase = words.slice(i, i + n).join(' ').replace(/[.'’-]+$/, '');
      const k = fold(phrase);
      const hit = index.get(k);
      if (!hit) continue;
      if ((n === 1 && NOT_PLACES.has(k) && !/^\p{Lu}/u.test(phrase)) || (n === 1 && k.length < 4)) continue;
      return hit;
    }
  }
  return undefined;
}

/** "Split, Croatia" style label for a city. */
export const cityLabel = (a: Pick<Airport, 'city' | 'country'>) => (a.country ? `${a.city}, ${a.country}` : a.city);

// ---- From parsed text ----

/**
 * Lays parsed text out on dates and places. Days without dates follow the
 * previous dated day; if none are dated they start on `startDate`.
 */
export function draftFromText(parsed: ParsedItinerary, opts: { today: string; startDate?: string }): TripDraft {
  const yearHint = parsed.year;
  const days: DraftDay[] = [];
  let prevDate: string | undefined;
  let prevNumber: number | undefined;
  let prevSpot: LatLng | undefined;
  const cityCount = new Map<string, { a: Airport; n: number }>();
  const count = (a: Airport | undefined, w = 1) => {
    if (!a) return;
    const c = cityCount.get(a.code) ?? { a, n: 0 };
    c.n += w;
    cityCount.set(a.code, c);
  };

  for (const raw of parsed.days) {
    let date: string;
    if (raw.date) {
      date = resolveDate(raw.date, yearHint, opts.today);
      // "Dec 30 … Jan 2" with no year runs into the next year.
      if (!raw.date.y && prevDate && date <= prevDate) date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
    }
    else if (prevDate) date = addDays(prevDate, raw.number !== undefined && prevNumber !== undefined && raw.number > prevNumber ? raw.number - prevNumber : 1);
    else date = addDays(opts.startDate ?? opts.today, raw.number !== undefined ? Math.max(0, raw.number - 1) : days.length);
    // Text that jumps backwards (a typo, or a year boundary we guessed wrong) keeps the order it was written in.
    if (prevDate && date <= prevDate) date = addDays(prevDate, 1);

    const dayCity = raw.title ? findCity(raw.title) : undefined;
    count(dayCity, 3);
    const stops: DraftStop[] = raw.stops.map((s) => {
      const named = s.where ? undefined : findCity(`${s.title} ${s.whereText ?? ''}`);
      if (s.kind !== 'flight') count(named);
      const flightSpot = s.flight ? (findAirport(s.flight.to) ?? findAirport(s.flight.from))?.location : undefined;
      const spot = s.where ?? (s.kind === 'flight' ? flightSpot : named?.location);
      return {
        key: key('s'),
        title: s.flight ? flightTitle(s.title, s.flight) : s.title,
        kind: s.kind,
        ...(s.time ? { time: s.time } : {}),
        ...(s.notes || s.flight?.number ? { notes: [s.flight?.number ? `Flight ${s.flight.number}.` : '', s.notes ?? ''].join(' ').trim() } : {}),
        ...(s.flight ? { flight: s.flight } : {}),
        ...(spot ? { spot } : {}),
        photoIds: [],
        keep: true,
      };
    });
    const ground = stops.filter((s) => s.kind !== 'flight' && s.spot).map((s) => s.spot!);
    const spot = dayCity?.location ?? (ground.length ? ground[0] : prevSpot);
    days.push({ key: key('d'), date, ...(raw.title ? { title: raw.title } : {}), ...(spot ? { spot } : {}), stops });
    prevDate = date;
    prevNumber = raw.number ?? (prevNumber !== undefined ? prevNumber + 1 : undefined);
    prevSpot = spot;
  }
  // Days before the first known place take the first place.
  const firstSpot = days.find((d) => d.spot)?.spot;
  for (const d of days) if (!d.spot && firstSpot) d.spot = firstSpot;

  const main = [...cityCount.values()].sort((a, b) => b.n - a.n)[0]?.a;
  const datesUnknown = days.length > 0 && !parsed.days.some((d) => d.date) && !opts.startDate;
  // A flight's pin goes at its airport on the trip's side (where you leave from on the way home), not the far end.
  const here = main?.location ?? firstSpot;
  if (here)
    for (const d of days)
      for (const s of d.stops) {
        if (!s.flight) continue;
        const ends = [findAirport(s.flight.from), findAirport(s.flight.to)].filter((a): a is Airport => !!a);
        if (ends.length) s.spot = ends.reduce((a, b) => (airportKm(a.location, here) <= airportKm(b.location, here) ? a : b)).location;
      }
  return {
    title: parsed.title ?? (main ? `${main.city} trip` : 'My trip'),
    destination: main?.city ?? '',
    country: main?.country ?? '',
    ...(main ? { center: main.location } : firstSpot ? { center: firstSpot } : {}),
    days,
    ...(datesUnknown ? { datesUnknown } : {}),
  };
}

/** "UA 123 SPU → EWR" reads better as "Flight Split (SPU) to Newark (EWR)"; longer titles are kept. */
function flightTitle(title: string, f: NonNullable<RawStop['flight']>): string {
  const rest = title.replace(/\b[A-Z]{3}\b|\b[A-Z0-9]{2}\s?\d{1,4}\b|flight|[→>\-–—]|\bto\b/gi, '').trim();
  if (rest.length > 3) return title;
  const name = (code: string) => {
    const a = findAirport(code);
    return a ? `${a.city} (${code})` : code;
  };
  return `Flight ${name(f.from)} to ${name(f.to)}`;
}

// ---- Photos ----

const snap = (p: LatLng): LatLng => ({
  lat: Math.round(p.lat / PIN_GRID) * PIN_GRID,
  lng: Math.round(p.lng / PIN_GRID) * PIN_GRID,
});
const minutes = (stamp: string) => Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14, 16));
const partOfDay = (time: string) => {
  const h = Number(time.slice(0, 2));
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
};
const nearCity = (p: LatLng) => {
  const a = nearestAirport(p);
  return airportKm(a.location, p) < 60 ? a : undefined;
};

/**
 * Adds photos to a draft (or builds one from photos alone). Photos taken on
 * a day the draft already has join the stop just before them, or the one
 * nearby; photos on other days become new stops, one per burst of photos
 * close in time and place. Photos with no date go on a last "More photos"
 * stop. With `usePlaces` off, photo positions are ignored entirely.
 */
export function addPhotos(draft: TripDraft, photos: ImportPhoto[], opts: { usePlaces: boolean; today: string }): TripDraft {
  // Undated text days with dated photos: start the text on the first photo's day.
  const firstShot = photos.map((p) => p.takenAt?.slice(0, 10)).filter((d): d is string => !!d && isIsoDate(d)).sort()[0];
  if (draft.datesUnknown && firstShot) draft = { ...shiftDraft(draft, firstShot), datesUnknown: undefined };
  const list = photos.slice(0, IMPORT_PHOTOS_MAX).map((p) => (opts.usePlaces ? p : { id: p.id, ...(p.takenAt ? { takenAt: p.takenAt } : {}) }));
  const days: DraftDay[] = draft.days.map((d) => ({ ...d, stops: d.stops.map((s) => ({ ...s, photoIds: [...s.photoIds] })) }));
  const dated = list.filter((p) => p.takenAt && isIsoDate(p.takenAt.slice(0, 10))).sort((a, b) => a.takenAt!.localeCompare(b.takenAt!));
  const undated = list.filter((p) => !dated.includes(p));
  const hadStops = days.some((d) => d.stops.length);

  // Photo bursts on days the draft doesn't cover, or that have no stops yet.
  type Burst = { date: string; photos: ImportPhoto[] };
  const bursts: Burst[] = [];
  for (const p of dated) {
    const date = p.takenAt!.slice(0, 10);
    const day = days.find((d) => d.date === date);
    if (day && day.stops.length) {
      const target = pickStop(day, p);
      target.photoIds.push(p.id);
      continue;
    }
    const last = bursts[bursts.length - 1];
    const prev = last?.photos[last.photos.length - 1];
    const sameBurst =
      last &&
      last.date === date &&
      minutes(p.takenAt!) - minutes(prev!.takenAt!) <= STOP_GAP_MIN &&
      !(p.gps && last.photos[0].gps && airportKm(p.gps, last.photos[0].gps) > STOP_GAP_KM);
    if (sameBurst) last.photos.push(p);
    else bursts.push({ date, photos: [p] });
  }
  for (const b of bursts) {
    const gps = b.photos.filter((p) => p.gps).map((p) => p.gps!);
    const spot = gps.length ? snap(average(gps)) : undefined;
    const city = spot ? nearCity(spot) : undefined;
    const time = b.photos[0].takenAt!.slice(11, 16);
    const stop: DraftStop = {
      key: key('s'),
      title: city ? `${partOfDay(time)} in ${city.city}` : `${partOfDay(time)} photos`,
      kind: 'place',
      time,
      ...(spot ? { spot, fromPhotos: true } : {}),
      photoIds: b.photos.map((p) => p.id),
      keep: true,
    };
    let day = days.find((d) => d.date === b.date);
    if (!day) {
      day = { key: key('d'), date: b.date, ...(city ? { title: city.city, spot: city.location } : {}), stops: [] };
      days.push(day);
    } else if (!day.spot && city) {
      day.spot = city.location;
      if (!day.title) day.title = city.city;
    }
    day.stops.push(stop);
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  if (undated.length) {
    if (!days.length) days.push({ key: key('d'), date: opts.today, stops: [] });
    // Before a flight that ends the trip, so it isn't placed after the flight home.
    const stops = days[days.length - 1].stops;
    let at = stops.length;
    while (at > 0 && stops[at - 1].kind === 'flight') at--;
    stops.splice(at, 0, { key: key('s'), title: 'More photos', kind: 'place', photoIds: undated.map((p) => p.id), keep: true });
  }

  let { title, destination, country, center } = draft;
  if (!center || !destination) {
    // The city most photo stops were near.
    const tally = new Map<string, { a: Airport; n: number }>();
    for (const d of days)
      for (const s of d.stops)
        if (s.fromPhotos && s.spot) {
          const a = nearCity(s.spot);
          if (a) tally.set(a.code, { a, n: (tally.get(a.code)?.n ?? 0) + s.photoIds.length });
        }
    const main = [...tally.values()].sort((x, y) => y.n - x.n)[0]?.a;
    if (main) {
      center ??= main.location;
      if (!destination) {
        destination = main.city;
        country ||= main.country ?? '';
      }
      if (!hadStops && (title === 'My trip' || !title)) title = `${main.city} trip`;
    }
  }
  const datesUnknown = (draft.datesUnknown || (!draft.days.length && !dated.length)) && !firstShot;
  return { title: title || 'My trip', destination, country, ...(center ? { center } : {}), days, ...(datesUnknown ? { datesUnknown } : {}) };
}

/** The stop a photo belongs with on a day that has stops: the nearest one if it has a position, else the last one before it. */
function pickStop(day: DraftDay, p: ImportPhoto): DraftStop {
  if (p.gps) {
    let best: DraftStop | undefined;
    let bestKm = Infinity;
    for (const s of day.stops) {
      if (!s.spot || s.kind === 'flight') continue;
      const d = airportKm(s.spot, p.gps);
      if (d < bestKm) {
        best = s;
        bestKm = d;
      }
    }
    if (best && bestKm < 1.5) return best;
  }
  const t = p.takenAt!.slice(11, 16);
  const before = day.stops.filter((s) => s.time && s.time <= t && s.kind !== 'flight');
  return before[before.length - 1] ?? day.stops.find((s) => s.kind !== 'flight') ?? day.stops[0];
}

function average(points: LatLng[]): LatLng {
  const n = points.length;
  return { lat: points.reduce((s, p) => s + p.lat, 0) / n, lng: points.reduce((s, p) => s + p.lng, 0) / n };
}

// ---- Edits from the review screen ----

/** Moves every day so the first one falls on `start`, keeping the gaps between them. */
export function shiftDraft(draft: TripDraft, start: string): TripDraft {
  if (!draft.days.length || !isIsoDate(start)) return draft;
  if (draft.datesUnknown) draft = { ...draft, datesUnknown: undefined };
  const delta = Math.round((Date.parse(`${start}T12:00:00Z`) - Date.parse(`${draft.days[0].date}T12:00:00Z`)) / 86_400_000);
  if (!delta) return draft;
  return { ...draft, days: draft.days.map((d) => ({ ...d, date: addDays(d.date, delta) })) };
}

/** Sets where the trip is. Days with no place of their own use it. */
export function setPlace(draft: TripDraft, a: Airport): TripDraft {
  return {
    ...draft,
    destination: a.city,
    country: a.country ?? draft.country,
    center: a.location,
    title: draft.title === 'My trip' ? `${a.city} trip` : draft.title,
  };
}

export function editStop(draft: TripDraft, stopKey: string, patch: Partial<Pick<DraftStop, 'title' | 'keep' | 'kind'>>): TripDraft {
  return {
    ...draft,
    days: draft.days.map((d) => ({ ...d, stops: d.stops.map((s) => (s.key === stopKey ? { ...s, ...patch } : s)) })),
  };
}

/** Takes a photo's position off its stop (e.g. where they stayed), leaving the stop at the day's place. */
export function dropPhotoSpot(draft: TripDraft, stopKey: string): TripDraft {
  return {
    ...draft,
    days: draft.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => (s.key === stopKey && s.fromPhotos ? { ...s, spot: undefined, fromPhotos: undefined } : s)),
    })),
  };
}

export const keptStops = (draft: TripDraft) => draft.days.reduce((n, d) => n + d.stops.filter((s) => s.keep).length, 0);

/** What still needs fixing before the draft can be saved, or null. */
export function draftProblem(draft: TripDraft): string | null {
  if (!draft.title.trim()) return 'Give the trip a name.';
  if (!draft.days.length) return 'Paste an itinerary or add photos first.';
  if (!keptStops(draft)) return 'Keep at least one stop.';
  if (draft.datesUnknown) return 'Pick the day the trip started.';
  if (!draft.center) return 'Pick where the trip was, so the stops land on the map.';
  return null;
}

// ---- Saving ----

export type NewTrip = Omit<Trip, 'id' | 'authorId' | 'members'>;

/**
 * The trip to save. `photoRefs` maps photo ids to their saved entries
 * (uploaded, metadata removed); photos without one are left off. `newId`
 * makes stop and day ids.
 */
export function draftToTrip(draft: TripDraft, photoRefs: Record<string, string>, newId: () => string): NewTrip {
  const center = draft.center!;
  const listed = draft.days.filter((d) => d.stops.some((s) => s.keep) || d.title);
  const days: Day[] = [];
  for (const d of listed) {
    const prev = days[days.length - 1];
    // Fill short gaps so the trip reads day by day.
    if (prev) {
      const gap = Math.round((Date.parse(`${d.date}T12:00:00Z`) - Date.parse(`${prev.date}T12:00:00Z`)) / 86_400_000);
      for (let k = 1; k < gap && gap <= FILL_GAP_DAYS; k++) days.push({ id: newId(), date: addDays(prev.date, k), stops: [] });
    }
    const base = d.spot ?? center;
    let spread = 0;
    const stops: Stop[] = d.stops
      .filter((s) => s.keep)
      .map((s) => {
        const photos = s.photoIds.map((id) => photoRefs[id]).filter((r): r is string => !!r);
        const flight: FlightInfo | undefined =
          s.kind === 'flight' && s.flight ? { from: s.flight.from, to: s.flight.to, ...(s.flight.number ? { number: s.flight.number } : {}) } : undefined;
        return {
          id: newId(),
          title: s.title.trim().slice(0, 120) || 'Stop',
          kind: s.kind,
          // Stops with no spot of their own fan out around the day's place, so their pins don't sit on top of each other.
          location: s.spot ?? fanOut(base, spread++),
          ...(s.time ? { startTime: s.time } : {}),
          ...(s.notes ? { notes: s.notes } : {}),
          tags: [],
          booking: { status: 'not_needed' },
          skippedBy: [],
          ...(photos.length ? { photos } : {}),
          ...(flight ? { flight } : {}),
        };
      });
    days.push({ id: newId(), date: d.date, ...(d.title ? { title: d.title.slice(0, 120) } : {}), stops });
  }
  return {
    title: draft.title.trim().slice(0, 120),
    destination: (draft.destination.trim() || draft.title.trim()).slice(0, 80),
    country: draft.country.trim().slice(0, 60),
    coverEmoji: '🗺️',
    startDate: days[0].date,
    endDate: days[days.length - 1].date,
    visibility: 'private',
    days,
    votes: [],
    expenses: [],
  };
}

/** A spot about 250 m from `c`, in a ring, for the n-th stop that has no place of its own. */
function fanOut(c: LatLng, n: number): LatLng {
  if (n === 0) return c;
  const angle = n * 2.4; // golden angle, so points don't line up
  const r = 0.0025 * Math.sqrt(n);
  return { lat: c.lat + r * Math.cos(angle), lng: c.lng + (r * Math.sin(angle)) / Math.max(0.2, Math.cos((c.lat * Math.PI) / 180)) };
}

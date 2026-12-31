/**
 * Getting from one stop to the next: how, roughly how long, roughly what it
 * costs, what it takes (be at the port early, book ahead, when to leave), and
 * a warning when the plan doesn't leave enough time.
 *
 * Everything here is an estimate from straight-line distance, with no outside
 * routing service (zero budget, and no traveler data leaves the app). Screens
 * label it as an estimate and link out to a maps app for real directions.
 *
 * Journeys that are already stops (flights, ferries, trains, "Drive to …")
 * aren't counted twice: the line before them only says what they take, and
 * their price belongs to the stop itself.
 */
import { findAirport } from './flights.ts';
import { convertCost, tripCurrency } from './fx.ts';
import { distanceKm } from './geo.ts';
import type { CostEstimate, LatLng, Stop, TravelMode, Trip } from './types.ts';

export const TRAVEL_MODES: TravelMode[] = ['walk', 'transit', 'taxi', 'drive'];

export type JourneyMode = 'ferry' | 'train' | 'bus' | 'drive' | 'other';

export type Leg = {
  /** Where this leg starts: the stop before, or last night's place to stay. */
  fromId: string;
  fromTitle: string;
  /** The stop this leg arrives at. The line is drawn just above it. */
  toId: string;
  /**
   * 'move': getting from one stop to the next.
   * 'journey': the next stop is itself the journey (a ferry, a train, a drive
   * to the next town), so the line only adds what it takes.
   */
  type: 'move' | 'journey';
  mode: TravelMode | JourneyMode;
  /** True when a traveler picked the mode; otherwise TripFork guessed it from distance. */
  picked: boolean;
  /** Modes a traveler can switch to (moves only). */
  options: TravelMode[];
  /** Straight-line distance in km. */
  km: number;
  minutes?: number;
  /** 'traveler' when the time comes from the stop's own notes ("About 2.5 hours"). */
  minutesFrom: 'estimate' | 'traveler';
  cost?: CostEstimate;
  /** A quicker or simpler other way, shown in smaller text, e.g. a taxi instead of transit. */
  alt?: { mode: TravelMode; minutes: number; cost?: CostEstimate };
  /** Local "HH:MM" to set off by, when the next stop has a time. */
  leaveBy?: string;
  /** What this leg or journey takes, short sentences. */
  needs: string[];
  /** Set when the plan doesn't leave enough time. */
  warning?: string;
  /** Long way overland with no journey planned. */
  farWarning?: string;
  /** https link to directions in a maps app. */
  directions?: string;
  /** Morning leg from where the travelers slept. */
  fromLodging?: boolean;
  /** Transport comes with a guided tour earlier in the day: no time or cost to add. */
  covered?: boolean;
};

export type DayTravel = {
  legs: Leg[];
  /** Time on the ground getting around, journeys included, flights not. */
  minutes: number;
  /** Per person, from every leg's cost. */
  cost?: CostEstimate;
  tight: number;
  /** Set when the day has a lot of travel in it. */
  warning?: string;
};

const CURRENCY = 'USD';
/** Straight lines are shorter than roads and paths. */
const DETOUR = 1.3;
const WALK_MAX_KM = 1.3;
/** Past this a stop marked as transit is a journey to somewhere else, not a pickup nearby. */
const JOURNEY_KM = 8;
const AIRPORT_BEFORE = 120;
const AIRPORT_AFTER = 30;
/** Estimates are rough: only warn when the plan is off by at least this much. */
const SLACK = 10;

// ---------------------------------------------------------------- estimates

function roadMinutes(km: number): number {
  // City streets for the first 10 km, then open road.
  const road = km * DETOUR;
  const city = Math.min(road, 10);
  return (city / 28) * 60 + (Math.max(0, road - 10) / 75) * 60;
}

const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);
const dollars = (cents: number) => Math.max(100, Math.round(cents / 100) * 100);

function estimate(mode: TravelMode, km: number): { minutes: number; cost?: CostEstimate } {
  switch (mode) {
    case 'walk': {
      const m = ((km * DETOUR) / 4.8) * 60;
      return { minutes: m < 5 ? Math.max(1, Math.round(m)) : round5(m) };
    }
    case 'taxi': {
      const road = km * DETOUR;
      return {
        minutes: round5(5 + roadMinutes(km)),
        cost: { lowCents: dollars(400 + 150 * road), highCents: dollars(500 + 250 * road), currency: CURRENCY, per: 'group' },
      };
    }
    case 'drive': {
      const road = km * DETOUR;
      return {
        minutes: round5(roadMinutes(km) + (km > 3 ? 5 : 0)),
        // Fuel and tolls on longer drives; parking is the traveler's call.
        cost: road >= 15 ? { lowCents: dollars(12 * road), highCents: dollars(22 * road), currency: CURRENCY, per: 'group' } : undefined,
      };
    }
    case 'transit': {
      if (km <= 30) {
        return {
          minutes: round5(10 + ((km * 1.35) / 28) * 60),
          cost: { lowCents: 200, highCents: 400, currency: CURRENCY, per: 'person' },
        };
      }
      // Between towns: train or bus.
      return {
        minutes: round5(20 + ((km * 1.25) / 70) * 60),
        cost: { lowCents: dollars(8 * km), highCents: dollars(20 * km), currency: CURRENCY, per: 'person' },
      };
    }
  }
}

function journeyMinutes(mode: JourneyMode, km: number): number {
  switch (mode) {
    case 'ferry':
      return round5(((km * 1.2) / 28) * 60 + 10);
    case 'train':
      return round5(10 + (km / 130) * 60);
    case 'bus':
      return round5(((km * DETOUR) / 55) * 60 + 10);
    case 'drive':
      return round5(roadMinutes(km));
    default:
      return round5(((km * DETOUR) / 60) * 60);
  }
}

/** "About 2.5 hours", "3 to 4 hours", "about 90 min" in a stop's notes, as minutes (the middle of a range). */
export function minutesInNotes(notes?: string): number | undefined {
  if (!notes) return undefined;
  const hours = /(\d+(?:\.\d+)?)(?:\s*(?:to|-|–)\s*(\d+(?:\.\d+)?))?\s*(?:hours?|hrs?)\b/i.exec(notes);
  if (hours) return Math.round(((Number(hours[1]) + Number(hours[2] ?? hours[1])) / 2) * 60);
  const mins = /(\d+)\s*(?:minutes?|mins?)\b/i.exec(notes);
  return mins ? Number(mins[1]) : undefined;
}

export function journeyMode(title: string): JourneyMode {
  const t = title.toLowerCase();
  if (/ferry|boat|catamaran|hydrofoil/.test(t)) return 'ferry';
  if (/train|rail|ice\b|tgv|eurostar/.test(t)) return 'train';
  if (/\bbus\b|coach|shuttle/.test(t)) return 'bus';
  if (/drive|\bcar\b|road trip/.test(t)) return 'drive';
  return 'other';
}

// ---------------------------------------------------------------- time helpers

export function toMin(t?: string): number | undefined {
  const m = t ? /^(\d{1,2}):(\d{2})$/.exec(t) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}

export function toClock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 95 -> "1 h 35 min". */
export function formatMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Least time worth spending at a stop before heading on. */
function minStay(s: Stop): number {
  switch (s.kind) {
    case 'excursion':
      return 90;
    case 'place':
    case 'food':
      return 45;
    case 'lodging':
      return 10;
    default:
      return 15;
  }
}

// ---------------------------------------------------------------- flights

const codesIn = (title: string) => [...title.matchAll(/\(([A-Z]{3})\)/g)].map((m) => m[1]);
const isArrival = (s: Stop) => /^land(s|ing)?\b|^arrive/i.test(s.title.trim());

/** Where a flight leaves from, if we can tell. */
function departureAirport(s: Stop): LatLng | undefined {
  if (isArrival(s)) return undefined;
  const code = s.flight?.from ?? codesIn(s.title)[0];
  return code ? findAirport(code)?.location : undefined;
}

/** Where a flight lands. */
function arrivalAirport(s: Stop): LatLng {
  const codes = codesIn(s.title);
  const code = s.flight?.to ?? (codes.length ? codes[codes.length - 1] : undefined);
  return (code ? findAirport(code)?.location : undefined) ?? s.location;
}

/** Local landing time on the stop's day, if known. */
function landing(s: Stop): number | undefined {
  if (s.flight?.arrivesNextDay) return undefined;
  if (s.flight?.arriveTime) return toMin(s.flight.arriveTime);
  return isArrival(s) ? toMin(s.startTime) : undefined;
}

// ---------------------------------------------------------------- car

const PICKUP = /(pick up|pickup|collect|rent)\b.*\b(car|rental)|car hire|rental car pick/i;
const DROPOFF = /(return|drop)\b.*\b(car|rental)/i;
/** A guided day trip: the guide handles getting between its stops. */
const GUIDED = /guided|day trip|day tour/i;

// ---------------------------------------------------------------- maps link

export function directionsUrl(from: LatLng, to: LatLng, mode: TravelMode | JourneyMode): string {
  const travelmode = mode === 'walk' ? 'walking' : mode === 'drive' || mode === 'taxi' ? 'driving' : 'transit';
  const p = (x: LatLng) => `${x.lat.toFixed(5)},${x.lng.toFixed(5)}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${p(from)}&destination=${p(to)}&travelmode=${travelmode}`;
}

// ---------------------------------------------------------------- legs

function guessMode(km: number, hasCar: boolean, late: boolean): TravelMode {
  if (km <= WALK_MAX_KM) return 'walk';
  if (hasCar) return 'drive';
  if (late && km <= 30) return 'taxi';
  return 'transit';
}

function optionsFor(km: number): TravelMode[] {
  return TRAVEL_MODES.filter((m) => (m === 'walk' ? km <= 5 : m === 'taxi' ? km <= 80 : true));
}

/** Stops the viewer is going to, in order. */
function visible(stops: Stop[], me?: string): Stop[] {
  return me ? stops.filter((s) => !s.skippedBy.includes(me)) : stops;
}

/**
 * Every day's legs, in order. Pass the viewer's id to plan around the stops
 * they're skipping.
 */
export function tripLegs(trip: Trip, me?: string): Leg[][] {
  // Estimates are worked out in US dollars, then shown in the trip's own currency (approximate rates in fx.ts).
  const currency = tripCurrency(trip);
  const local = (c?: CostEstimate): CostEstimate | undefined => {
    const x = c ? (convertCost(c, currency) ?? c) : undefined;
    if (!x || x === c) return x;
    // Converted estimates shouldn't look precise: whole units.
    return { ...x, lowCents: dollars(x.lowCents), ...(x.highCents !== undefined ? { highCents: dollars(x.highCents) } : {}) };
  };
  return legsInUsd(trip, me).map((day) =>
    day.map((l) => {
      const cost = local(l.cost);
      const alt = l.alt ? { ...l.alt, ...(l.alt.cost ? { cost: local(l.alt.cost) } : {}) } : undefined;
      return { ...l, ...(cost ? { cost } : {}), ...(alt ? { alt } : {}) };
    }),
  );
}

function legsInUsd(trip: Trip, me?: string): Leg[][] {
  let hasCar = false;
  let lodging: Stop | undefined;
  return trip.days.map((day) => {
    const stops = visible(day.stops, me);
    const legs: Leg[] = [];
    /** When a journey stop ends, so the next leg knows when travelers are free. */
    let freeAt: number | undefined;
    let prev: Stop | undefined;
    /** When a guided day trip started today, if one did (minutes, or -1 when it has no time). */
    let tourStart: number | undefined;
    for (const s of stops) {
      // Start of the day: from last night's place to stay, if it's nearby.
      let from = prev;
      let fromLodging = false;
      if (
        !from &&
        lodging &&
        s.kind !== 'lodging' &&
        s.kind !== 'flight' &&
        (distanceKm(lodging.location, s.location) < 60 || s.kind === 'transit')
      ) {
        from = lodging;
        fromLodging = true;
      }
      if (from && PICKUP.test(from.title)) hasCar = true;
      if (s.kind === 'lodging') tourStart = undefined;
      const leg = from ? buildLeg(from, s, { hasCar, freeAt: prev ? freeAt : undefined, fromLodging, onTour: onTour(tourStart, s) }) : undefined;
      if (leg) legs.push(leg);

      freeAt = undefined;
      if (s.kind === 'excursion' && GUIDED.test(`${s.title} ${s.notes ?? ''}`)) tourStart = toMin(s.startTime) ?? -1;
      // Only a time the traveler wrote down is sure enough to warn against.
      if (leg?.type === 'journey' && leg.minutes && leg.minutesFrom === 'traveler') {
        const start = toMin(s.startTime);
        if (start !== undefined) freeAt = start + leg.minutes;
      }
      if (leg?.type === 'journey' && leg.mode === 'drive') hasCar = true;
      if (PICKUP.test(s.title)) hasCar = true;
      if (DROPOFF.test(s.title)) hasCar = false;
      if (s.kind === 'lodging') lodging = s;
      prev = s;
    }
    return legs;
  });
}

export function dayLegs(trip: Trip, dayIndex: number, me?: string): Leg[] {
  return tripLegs(trip, me)[dayIndex] ?? [];
}

/**
 * A sight soon after a guided day trip starts is part of it (the guide gets
 * you there). Dinner, nightlife, or anything hours later is back on your own.
 */
function onTour(tourStart: number | undefined, b: Stop): boolean {
  if (tourStart === undefined) return false;
  if (b.kind !== 'place' && b.kind !== 'excursion') return false;
  if (b.tags.includes('nightlife') || b.tags.includes('culinary')) return false;
  const at = toMin(b.startTime);
  return tourStart < 0 || at === undefined || at - tourStart <= 6 * 60;
}

type Ctx = { hasCar: boolean; freeAt?: number; fromLodging: boolean; onTour: boolean };

function buildLeg(a: Stop, b: Stop, ctx: Ctx): Leg | undefined {
  // Flight to flight is one journey: nothing to add between them.
  if (a.kind === 'flight' && b.kind === 'flight') return undefined;

  const base = { fromId: a.id, fromTitle: a.title, toId: b.id, fromLodging: ctx.fromLodging };
  if (ctx.onTour && !b.travelTo && b.kind !== 'flight' && b.kind !== 'transit') {
    return { ...base, type: 'move', mode: 'other', picked: false, options: [], km: distanceKm(a.location, b.location), minutesFrom: 'estimate', needs: [], covered: true };
  }
  const startB = toMin(b.startTime);
  const needs: string[] = [];

  // ---- the next stop is a journey itself (ferry, train, drive to the next town)
  const origin = a.kind === 'flight' ? arrivalAirport(a) : a.location;
  const gapKm = distanceKm(origin, b.location);
  if (b.kind === 'transit' && gapKm > JOURNEY_KM) {
    const mode = journeyMode(b.title);
    const told = minutesInNotes(b.notes);
    const minutes = told ?? journeyMinutes(mode, gapKm);
    const buffer = mode === 'ferry' ? 30 : mode === 'train' || mode === 'bus' ? 15 : 0;
    const place = mode === 'ferry' ? 'the port' : mode === 'train' ? 'the station' : 'the stop';
    let leaveBy: string | undefined;
    if (buffer) {
      if (startB !== undefined) {
        leaveBy = toClock(startB - buffer);
        needs.push(`Be at ${place} by ${clock12(startB - buffer)}`);
      } else needs.push(`Be at ${place} ${buffer} min early`);
    }
    if (b.booking.status === 'to_book' || (b.booking.status === 'not_needed' && (mode === 'ferry' || mode === 'train'))) {
      needs.push(mode === 'ferry' ? 'Book ahead, summer ferries sell out' : mode === 'train' ? 'Book ahead for cheaper fares and a seat' : 'Book ahead');
    }
    if (mode === 'drive' && !ctx.hasCar) needs.push('Needs a car');
    const est = mode === 'drive' ? estimate('drive', gapKm) : undefined;
    const warning = startB !== undefined ? checkTime(a, startB - buffer, 0, ctx) : undefined;
    return {
      ...base,
      type: 'journey',
      mode,
      picked: false,
      options: [],
      km: gapKm,
      minutes,
      minutesFrom: told ? 'traveler' : 'estimate',
      ...(est?.cost ? { cost: est.cost } : {}),
      ...(leaveBy ? { leaveBy } : {}),
      needs,
      ...(warning ? { warning } : {}),
      directions: directionsUrl(origin, b.location, mode === 'other' ? 'transit' : mode),
    };
  }

  // ---- a regular move
  let to = b.location;
  if (b.kind === 'flight') {
    const dep = departureAirport(b);
    if (!dep) return undefined;
    to = dep;
  }
  const km = distanceKm(origin, to);
  if (km < 0.05) return undefined;

  const late = (startB !== undefined && (startB >= 23 * 60 || startB < 5 * 60)) || (toMin(a.startTime) ?? 0) >= 22 * 60 + 30;
  const picked = b.travelTo && TRAVEL_MODES.includes(b.travelTo.mode) ? b.travelTo.mode : undefined;
  const mode = picked ?? guessMode(km, ctx.hasCar, late);
  const est = estimate(mode, km);
  const alt =
    mode === 'transit' && km <= 30 && !picked ? { mode: 'taxi' as const, ...estimate('taxi', km) } : undefined;

  // When the travelers have to be there.
  let deadline = startB;
  if (b.kind === 'flight' && startB !== undefined) {
    deadline = startB - AIRPORT_BEFORE;
    needs.push(`Be at the airport by ${clock12(deadline)}, 2 hours before (3 for international)`);
  } else if (b.kind === 'flight') {
    needs.push('Be at the airport 2 hours before (3 for international)');
  }
  if (a.kind === 'flight') needs.push(`Allow about ${AIRPORT_AFTER} min to get out of the airport`);
  if (late && mode === 'transit') needs.push('Late: transit may have stopped, so plan a taxi');
  if (mode === 'drive' && !ctx.hasCar) needs.push('Needs a car');

  const leaveBy = deadline !== undefined && (est.minutes >= 20 || b.kind === 'flight') ? deadline - est.minutes : undefined;

  const warning = deadline !== undefined ? checkTime(a, deadline, est.minutes, ctx) : undefined;

  const farWarning =
    mode !== 'drive' && mode !== 'taxi' && km > 400
      ? `Long way: about ${formatMinutes(est.minutes)} overland. Add a flight or train to the plan?`
      : undefined;

  return {
    ...base,
    type: 'move',
    mode,
    picked: !!picked,
    options: optionsFor(km),
    km,
    minutes: est.minutes,
    minutesFrom: 'estimate',
    ...(est.cost ? { cost: est.cost } : {}),
    ...(alt ? { alt } : {}),
    ...(leaveBy !== undefined ? { leaveBy: toClock(leaveBy) } : {}),
    needs,
    ...(warning ? { warning } : {}),
    ...(farWarning ? { farWarning } : {}),
    directions: directionsUrl(origin, to, mode),
  };
}

/** A warning when leaving `a` and travelling `minutes` can't make `deadline`. */
function checkTime(a: Stop, deadline: number, minutes: number, ctx: Ctx): string | undefined {
  const getHere = minutes ? `getting here takes about ${formatMinutes(minutes)}` : '';
  const landed = a.kind === 'flight' ? landing(a) : undefined;
  if (landed !== undefined) {
    const spare = deadline - landed - AIRPORT_AFTER - minutes;
    if (spare <= -SLACK) return `Tight: you land at ${clock12(landed)}${getHere ? ` and ${getHere}` : ''}, so you'd be about ${formatMinutes(-spare)} late`;
    return undefined;
  }
  if (ctx.freeAt !== undefined) {
    const spare = deadline - ctx.freeAt - minutes;
    if (spare <= -SLACK) return `Tight: ${a.title} gets in around ${clock12(ctx.freeAt)}, so you'd be about ${formatMinutes(-spare)} late`;
    return undefined;
  }
  if (ctx.fromLodging || a.kind === 'flight' || a.kind === 'transit') return undefined;
  const startA = toMin(a.startTime);
  if (startA === undefined || deadline < startA) return undefined;
  const stay = deadline - startA - minutes;
  if (stay <= 0) return `Not enough time: ${getHere || 'this starts'} and ${a.title} starts at ${clock12(startA)}`;
  if (stay < minStay(a) - SLACK) return `Tight: leaves only ${stay} min at ${a.title}`;
  return undefined;
}

// ---------------------------------------------------------------- totals

/** A leg's cost for one person. Group costs (a taxi, a car) are split across the travelers. */
function perPerson(c: CostEstimate, travelers: number): { low: number; high: number } {
  const n = c.per === 'group' ? Math.max(1, travelers) : 1;
  return { low: c.lowCents / n, high: (c.highCents ?? c.lowCents) / n };
}

export function sumTravelCost(legs: Leg[], travelers: number): CostEstimate | undefined {
  let low = 0;
  let high = 0;
  for (const l of legs) {
    if (!l.cost) continue;
    const p = perPerson(l.cost, travelers);
    low += p.low;
    high += p.high;
  }
  if (!high) return undefined;
  const currency = legs.find((l) => l.cost)?.cost?.currency ?? CURRENCY;
  return { lowCents: dollars(low), highCents: dollars(high), currency, per: 'person' };
}

/** One day's travel cost, per person. For the prices work's day and trip totals. */
export function dayTravelCost(trip: Trip, dayIndex: number, me?: string): CostEstimate | undefined {
  return sumTravelCost(dayLegs(trip, dayIndex, me), trip.members.length);
}

export function dayTravel(legs: Leg[], travelers: number): DayTravel {
  const minutes = legs.reduce((n, l) => n + (l.minutes ?? 0), 0);
  const tight = legs.filter((l) => l.warning).length;
  return {
    legs,
    minutes,
    cost: sumTravelCost(legs, travelers),
    tight,
    ...(minutes >= 5 * 60 ? { warning: `Long travel day: about ${formatMinutes(round5(minutes))} getting around` } : {}),
  };
}

// ---------------------------------------------------------------- labels

export const MODE_LABEL: Record<TravelMode | JourneyMode, string> = {
  walk: 'Walk',
  transit: 'Transit',
  taxi: 'Taxi',
  drive: 'Drive',
  ferry: 'Ferry',
  train: 'Train',
  bus: 'Bus',
  other: 'Journey',
};

export const MODE_ICON: Record<TravelMode | JourneyMode, string> = {
  walk: '🚶',
  transit: '🚇',
  taxi: '🚕',
  drive: '🚗',
  ferry: '⛴️',
  train: '🚆',
  bus: '🚌',
  other: '🧭',
};

/** "Transit" is a train or bus between towns. */
export function modeLabel(l: Pick<Leg, 'mode' | 'km'>): string {
  if (l.mode === 'transit' && l.km > 30) return 'Train or bus';
  return MODE_LABEL[l.mode];
}

export function formatCostEstimate(c: CostEstimate): string {
  const f = (cents: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: c.currency, maximumFractionDigits: 0 }).format(cents / 100);
  const range = c.highCents && c.highCents !== c.lowCents ? `${f(c.lowCents)}–${f(c.highCents)}` : f(c.lowCents);
  return `~${range}${c.per === 'person' ? ' pp' : ''}`;
}

/** "14:35" -> "2:35 PM". */
export function clock12(min: number): string {
  const t = toClock(min);
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// ---------------------------------------------------------------- edits

/** Set or clear (mode undefined) how the travelers get to a stop. */
export function setTravelMode(t: Trip, stopId: string, mode: TravelMode | undefined): Trip {
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        if (s.id !== stopId) return s;
        const { travelTo, ...rest } = s;
        void travelTo;
        return mode && TRAVEL_MODES.includes(mode) ? { ...rest, travelTo: { mode } } : rest;
      }),
    })),
  };
}

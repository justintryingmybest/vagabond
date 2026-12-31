/**
 * Turns "areas I want to visit + dates + interests" into proposed itineraries.
 * Pure functions: the Plan screen fetches candidates and weather, this module
 * ranks and arranges them.
 */
import { anchorLabel, eventDate, placeAnchor } from './anchor.ts';
import { addDays } from './dates.ts';
import { type RankedLodging } from './lodging.ts';
import { type Area, distanceKm, inAnyArea } from './geo.ts';
import { addHomeTravel, type HomeTrip } from './home-travel.ts';
import { legOfDay, legRanges } from './legs.ts';
import type { Day, Interest, LatLng, Stop, Trip, TripAnchor } from './types.ts';
import { type DayWeather, type RainPlan, rainPlans, weatherTips } from './weather-advice.ts';

export type Candidate = {
  id: string;
  title: string;
  location: LatLng;
  tags: Interest[];
  rating?: number;
  kind: Stop['kind'];
  bookingUrl?: string;
  provider?: string;
  priceCents?: number;
  /** Place page this candidate came from. */
  placeId?: string;
  /** Which leg of the trip (index into ProposalInput.legs) it was found in. */
  leg?: number;
};

/** One part of a trip in several parts, in order. */
export type TripLeg = { name: string; days: number; center: LatLng };

export type ProposalSource = 'event' | 'trending' | 'forked' | 'top-rated' | 'excursions';

export type Proposal = {
  id: string;
  source: ProposalSource;
  title: string;
  destination: string;
  country: string;
  blurb: string;
  days: Day[];
  /** Fork count for community trips. */
  forks?: number;
  /** Forks in the last 7 days. */
  recentForks?: number;
  eventName?: string;
  /** Suggested place to stay, ranked by the traveler's preferences. */
  stay?: RankedLodging;
  basedOnTripId?: string;
  weatherAdjusted: boolean;
  /** For a trip in several parts: each part's name and its days (1-based). */
  legs?: { name: string; first: number; last: number }[];
  /** Rainy days that still have outdoor plans, with indoor stand-ins. */
  rainPlans?: RainPlan[];
};

export type ProposalInput = {
  areas: Area[];
  startDate: string;
  dayCount: number;
  interests: Interest[];
  publishedTrips: Trip[];
  forkCounts: Record<string, number>;
  recentForks: Record<string, number>;
  places: Candidate[];
  excursions: Candidate[];
  weather?: DayWeather[];
  /** Phrase like "in your area" for titles. */
  areaLabel: string;
  /** Place name for generated trips, e.g. from a community trip in the area. */
  destination: string;
  country: string;
  /** Already ranked for the traveler; the first one is suggested. */
  lodging?: RankedLodging[];
  /**
   * The fixed event the trip is built around. Its date must be one of the
   * trip's dates. It's placed on its day and locked; the open days are
   * filled starting with places closest to it.
   */
  anchor?: TripAnchor;
  /**
   * Parts of the trip, in order, when the traveler drew more than one area.
   * Their days add up to dayCount. Candidates say which leg they're in.
   */
  legs?: TripLeg[];
  /** Where the traveler leaves from and returns to. Adds the flights there and back. */
  home?: HomeTrip;
};

/** Other stops on the event's own day, so the day stays about the event. */
const EVENT_DAY_STOPS = 1;

const STOPS_PER_DAY = 3;
/** A fork this week counts as much as five older ones. */
const RECENT_WEIGHT = 5;
const TRENDING_MIN = 5;

export function proposeItineraries(given: ProposalInput): Proposal[] {
  // A place found from two areas belongs to the earlier part of the trip, so it isn't planned twice.
  const input = multiLeg(given)
    ? { ...given, places: firstLegOnly(given.places), excursions: firstLegOnly(given.excursions) }
    : given;
  const out: Proposal[] = [];
  const dates = Array.from({ length: input.dayCount }, (_, i) => addDays(input.startDate, i));

  // 1. Community trips that pass through the drawn areas: events and trending
  // trips first, then most forked overall.
  const heat = (id: string) =>
    (input.forkCounts[id] ?? 0) + (input.recentForks[id] ?? 0) * RECENT_WEIGHT;
  const community = input.publishedTrips
    .map((t) => ({
      t,
      hits: t.days.flatMap((d) => d.stops).filter((s) => inAnyArea(s.location, input.areas)).length,
    }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => heat(b.t.id) - heat(a.t.id))
    .slice(0, 3);

  for (const { t } of community) {
    const days = dates.map((date, i) => {
      const src = t.days[i % t.days.length];
      return {
        id: `p-${t.id}-${i}`,
        date,
        title: src.title,
        stops: src.stops.map((s) => cleanStop(s, `${t.id}-${i}`)),
      };
    });
    const forks = input.forkCounts[t.id] ?? 0;
    const recent = input.recentForks[t.id] ?? 0;
    const source: ProposalSource = t.event
      ? 'event'
      : recent >= TRENDING_MIN
        ? 'trending'
        : 'forked';
    const lead = t.event
      ? `Built around ${t.event.name} (${t.event.when.toLowerCase()}). `
      : recent >= TRENDING_MIN
        ? `${recent} forks this week. `
        : '';
    out.push(
      finish(input, {
        id: `forked-${t.id}`,
        source,
        title: t.title,
        destination: t.destination,
        country: t.country,
        blurb:
          lead +
          (t.days.length < input.dayCount
            ? `${forks} people forked this ${t.days.length}-day trip. Repeated to fill ${input.dayCount} days; edit freely.`
            : `${forks} people forked this trip.`),
        days: days.slice(0, input.dayCount),
        forks,
        recentForks: recent,
        eventName: t.event?.name,
        basedOnTripId: t.id,
        weatherAdjusted: false,
      }),
    );
  }

  // 2. Highest-rated places that match the traveler's interests.
  const liked = (c: Candidate) =>
    input.interests.length === 0 || c.tags.some((t) => input.interests.includes(t));
  const rank = (cs: Candidate[]) =>
    [...cs].sort((a, b) => Number(liked(b)) - Number(liked(a)) || (b.rating ?? 0) - (a.rating ?? 0));
  const ranked = rank(input.places);
  const legs = multiLeg(input);
  if (ranked.length > 0) {
    const arrangeSpan = (cands: Candidate[], span: string[], prefix: string) =>
      input.anchor && span.includes(input.anchor.date)
        ? arrangeAround(cands.slice(0, span.length * STOPS_PER_DAY), span, input.anchor, prefix)
        : arrange(cands.slice(0, span.length * STOPS_PER_DAY), span, prefix);
    const days = legs
      ? legRanges(legs.map((l) => l.days)).flatMap((r, li) =>
          arrangeSpan(rank(input.places.filter((c) => c.leg === li)), dates.slice(r.first - 1, r.last), `tr-${li}`),
        )
      : arrangeSpan(ranked, dates, 'tr');
    out.push(
      finish(input, {
        id: 'top-rated',
        source: 'top-rated',
        title: `Top-rated ${input.areaLabel}`,
        destination: input.destination,
        country: input.country,
        blurb: input.anchor
          ? `The highest-rated spots for ${listInterests(input.interests)}, closest to it on the days nearest it.`
          : legs
            ? `The highest-rated spots for ${listInterests(input.interests)} in each part of the trip, in the order you drew them.`
            : `The highest-rated spots for ${listInterests(input.interests)}, grouped so each day stays in one part of the map.`,
        days,
        weatherAdjusted: false,
      }),
    );
  }

  // 3. One bookable excursion per day, filled out with nearby places.
  if (input.excursions.length > 0) {
    const legDays = legs?.map((l) => l.days);
    const starts = legDays ? legRanges(legDays).map((r) => r.first - 1) : [0];
    const days = dates.map((date, i) => {
      // With several parts, each day's tour and stops come from that day's part.
      const li = legDays ? legOfDay(legDays, i) : undefined;
      const k = i - (li === undefined ? 0 : starts[li]);
      const pool = li === undefined ? input.excursions : input.excursions.filter((c) => c.leg === li);
      const placesHere = li === undefined ? ranked : ranked.filter((c) => c.leg === li);
      const exc = pool.length ? pool[k % pool.length] : undefined;
      const near = exc?.location ?? legs?.[li ?? 0]?.center ?? placesHere[0]?.location;
      const nearby = placesHere
        .filter((p) => p.id !== exc?.id)
        .sort((a, b) => (near ? distanceKm(a.location, near) - distanceKm(b.location, near) : 0))
        .slice(k * 2, k * 2 + (exc ? 2 : STOPS_PER_DAY));
      return {
        id: `p-exc-${i}`,
        date,
        ...(exc ? { title: exc.title } : {}),
        stops: [...(exc ? [exc] : []), ...nearby].map((c, n) => toStop(c, `exc-${i}-${n}`)),
      };
    });
    out.push(
      finish(input, {
        id: 'excursions',
        source: 'excursions',
        title: `A tour a day ${input.areaLabel}`,
        destination: input.destination,
        country: input.country,
        blurb: 'Built around bookable tours and activities, with nearby stops for the rest of the day.',
        days,
        weatherAdjusted: false,
      }),
    );
  }

  if (!legs) return out;
  const ranges = legRanges(legs.map((l) => l.days));
  // Community trips keep their own shape; the generated plans follow the legs.
  return out.map((p) =>
    p.basedOnTripId ? p : { ...p, legs: legs.map((l, i) => ({ name: l.name, ...ranges[i] })) },
  );
}

function firstLegOnly(cs: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  return [...cs]
    .sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0))
    .filter((c) => {
      const key = c.placeId ?? c.title;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** The legs, when the trip has more than one and they cover every day. */
function multiLeg(input: ProposalInput): TripLeg[] | undefined {
  const legs = input.legs;
  if (!legs || legs.length < 2) return undefined;
  return legs.reduce((n, l) => n + l.days, 0) === input.dayCount ? legs : undefined;
}

/**
 * Days nearest the event get the places nearest the event, so the trip
 * starts close by and spreads out the further it gets from the event.
 */
function arrangeAround(cands: Candidate[], dates: string[], a: TripAnchor, prefix: string): Day[] {
  const near = [...cands].sort((x, y) => distanceKm(x.location, a.location) - distanceKm(y.location, a.location));
  const at = Math.max(0, dates.indexOf(a.date));
  const order = dates.map((_, i) => i).sort((x, y) => Math.abs(x - at) - Math.abs(y - at) || x - y);
  const per = Math.max(1, Math.ceil(near.length / dates.length));
  const out: Day[] = dates.map((date, i) => ({ id: `p-${prefix}-${i}`, date, stops: [] }));
  order.forEach((dayIndex, rank) => {
    out[dayIndex].stops = near.slice(rank * per, rank * per + per).map((c, n) => toStop(c, `${prefix}-${dayIndex}-${n}`));
  });
  return out;
}

/** Group candidates into days by longitude so each day is geographically tight. */
function arrange(cands: Candidate[], dates: string[], prefix: string): Day[] {
  const sorted = [...cands].sort((a, b) => a.location.lng - b.location.lng);
  const per = Math.max(1, Math.ceil(sorted.length / dates.length));
  return dates.map((date, i) => ({
    id: `p-${prefix}-${i}`,
    date,
    stops: sorted.slice(i * per, i * per + per).map((c, n) => toStop(c, `${prefix}-${i}-${n}`)),
  }));
}

/** Apply weather swaps so outdoor-heavy days land on drier dates. */
function finish(input: ProposalInput, p: Proposal): Proposal {
  p = { ...p, stay: input.lodging?.[0] };
  const a = input.anchor;
  if (a) {
    // The event day keeps the event and the extra stop nearest to it.
    const days = p.days.map((d) =>
      d.date !== a.date
        ? d
        : {
            ...d,
            // No tours on the event day, and no set times that could clash with it.
            stops: d.stops
              .filter((s) => s.kind !== 'excursion' && s.kind !== 'flight')
              .sort((x, y) => distanceKm(x.location, a.location) - distanceKm(y.location, a.location))
              .slice(0, EVENT_DAY_STOPS)
              .map((s) => {
                const free = { ...s };
                delete free.startTime;
                return free;
              }),
          },
    );
    p = {
      ...p,
      days: placeAnchor(days, a),
      blurb: `Built around your ${anchorLabel(a.kind).toLowerCase()} on ${eventDate(a.date)}${a.startTime ? ` at ${a.startTime}` : ''}, which stays locked. ${p.blurb}`,
    };
  }
  let days = p.days;
  let adjusted = false;
  const legs = multiLeg(input);
  const legDays = legs?.map((l) => l.days);
  for (const tip of input.weather ? weatherTips(days, input.weather) : []) {
    if (tip.kind !== 'swap') continue;
    const ai = days.findIndex((d) => d.id === tip.dayId);
    const bi = days.findIndex((d) => d.id === tip.withDayId);
    // Days only trade places within the same part of the trip.
    if (legDays && legOfDay(legDays, ai) !== legOfDay(legDays, bi)) continue;
    const a = days[ai];
    const b = days[bi];
    days = days.map((d) =>
      d.id === a.id ? { ...d, title: b.title, stops: b.stops } : d.id === b.id ? { ...d, title: a.title, stops: a.stops } : d,
    );
    adjusted = true;
  }
  if (input.home) {
    const all = input.areas.flatMap((x) => x.points);
    const middle = all.length ? centerOf(all) : days[0]?.stops[0]?.location;
    const arrive = legs?.[0]?.center ?? middle;
    const leave = legs?.[legs.length - 1]?.center ?? middle;
    if (arrive && leave) days = addHomeTravel(days, input.home, arrive, leave);
  }
  const plans = input.weather ? rainPlans(days, input.weather, [...input.places, ...input.excursions]) : [];
  return { ...p, days, weatherAdjusted: adjusted, ...(plans.length ? { rainPlans: plans } : {}) };
}

function centerOf(points: LatLng[]): LatLng {
  return {
    lat: points.reduce((n, x) => n + x.lat, 0) / points.length,
    lng: points.reduce((n, x) => n + x.lng, 0) / points.length,
  };
}

function toStop(c: Candidate, id: string): Stop {
  return {
    id: `s-${id}`,
    title: c.title,
    kind: c.kind,
    location: c.location,
    tags: c.tags,
    skippedBy: [],
    ...(c.placeId ? { placeId: c.placeId } : {}),
    booking: c.bookingUrl
      ? { status: 'to_book', url: c.bookingUrl, provider: c.provider, priceCents: c.priceCents }
      : { status: 'not_needed' },
  };
}

function cleanStop(s: Stop, suffix: string): Stop {
  return {
    ...s,
    id: `${s.id}-${suffix}`,
    skippedBy: [],
    booking:
      s.booking.status === 'not_needed'
        ? { status: 'not_needed' }
        : { status: 'to_book', url: s.booking.url, provider: s.booking.provider },
  };
}

function listInterests(i: Interest[]): string {
  if (i.length === 0) return 'everything';
  if (i.length === 1) return i[0];
  return `${i.slice(0, -1).join(', ')} and ${i[i.length - 1]}`;
}

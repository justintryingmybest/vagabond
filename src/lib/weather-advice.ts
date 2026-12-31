import type { Day, Stop } from './types.ts';

/** Minimal weather shape so this module stays free of app imports. */
export type DayWeather = {
  date: string;
  rainChance: number;
  sky: string;
  highC?: number;
  /** forecast: the next ~16 days. typical: past years on these dates. estimate: a rough guess. */
  source?: 'forecast' | 'typical' | 'estimate';
};

export type WeatherTip =
  | { kind: 'swap'; dayId: string; withDayId: string; reason: string }
  | { kind: 'indoor'; dayId: string; stopIds: string[]; reason: string };

const OUTDOOR_KINDS = new Set<Stop['kind']>(['excursion']);

/** A stop counts as outdoor if it's tagged outdoors or is an excursion. */
export function isOutdoor(stop: Stop): boolean {
  return stop.tags.includes('outdoors') || OUTDOOR_KINDS.has(stop.kind);
}

/** A day with part of the trip's fixed event (a wedding, a concert) or a flight never moves. */
const locked = (d: Day) => d.stops.some((s) => !!s.anchorId || s.kind === 'flight');

const BAD = 60; // rain chance (%) that makes outdoor plans risky
const GOOD = 35;

/**
 * For each wet day with outdoor stops, suggest swapping with a drier day that
 * has fewer outdoor stops; otherwise suggest indoor alternatives.
 */
export function weatherTips(days: Day[], weather: DayWeather[]): WeatherTip[] {
  const byDate = new Map(weather.map((w) => [w.date, w]));
  const tips: WeatherTip[] = [];
  const usedInSwap = new Set<string>();

  for (const day of days) {
    const w = byDate.get(day.date);
    if (!w || w.rainChance < BAD || usedInSwap.has(day.id)) continue;
    const outdoor = day.stops.filter(isOutdoor);
    if (outdoor.length === 0) continue;

    const candidate = (locked(day) ? [] : days)
      .filter((d) => d.id !== day.id && !usedInSwap.has(d.id) && !locked(d))
      .map((d) => ({ d, w: byDate.get(d.date) }))
      .filter((x) => x.w && x.w.rainChance <= GOOD)
      .filter((x) => x.d.stops.filter(isOutdoor).length < outdoor.length)
      .sort((a, b) => a.w!.rainChance - b.w!.rainChance)[0];

    if (candidate) {
      usedInSwap.add(day.id).add(candidate.d.id);
      tips.push({
        kind: 'swap',
        dayId: day.id,
        withDayId: candidate.d.id,
        reason: `${w.rainChance}% chance of rain on ${day.date}; ${candidate.d.date} looks drier (${candidate.w!.rainChance}%).`,
      });
    } else {
      tips.push({
        kind: 'indoor',
        dayId: day.id,
        stopIds: outdoor.map((s) => s.id),
        reason: locked(day)
          ? `${w.rainChance}% chance of rain on ${day.date}, the day of your fixed event. It stays put, so pack for rain and have an indoor backup for the rest of the day.`
          : `${w.rainChance}% chance of rain on ${day.date}. Have an indoor backup ready.`,
      });
    }
  }
  return tips;
}

/** An indoor place that could stand in for an outdoor stop on a rainy day. */
export type IndoorOption = Pick<Stop, 'title' | 'location' | 'tags' | 'kind' | 'placeId'> & { id: string; rating?: number };

export type RainPlan = {
  dayId: string;
  date: string;
  rainChance: number;
  source?: DayWeather['source'];
  /** Outdoor stops on the day, each with an indoor stand-in nearby. */
  swaps: { stopId: string; stopTitle: string; alt: Stop }[];
};

const INDOOR_TAGS = new Set(['museums', 'art', 'culinary', 'shopping', 'history']);

/** Indoor enough to wait out the rain: not tagged outdoors, not a tour, and a museum, gallery, food or shop. */
export function isIndoor(o: IndoorOption): boolean {
  if (o.kind === 'excursion' || o.tags.includes('outdoors')) return false;
  return o.kind === 'food' || o.tags.some((t) => INDOOR_TAGS.has(t));
}

const km = (a: Stop['location'], b: Stop['location']) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371;
};

/**
 * For wet days that still have outdoor plans (after any swaps), suggest an
 * indoor stand-in for each outdoor stop: the closest indoor option within
 * 25 km that isn't already on the trip. The event's own stops and flights
 * are never swapped.
 */
export function rainPlans(days: Day[], weather: DayWeather[], options: IndoorOption[]): RainPlan[] {
  const byDate = new Map(weather.map((w) => [w.date, w]));
  const onTrip = new Set(days.flatMap((d) => d.stops.map((s) => s.placeId ?? s.title)));
  const used = new Set<string>();
  const indoor = options.filter(isIndoor);
  const out: RainPlan[] = [];
  for (const day of days) {
    const w = byDate.get(day.date);
    if (!w || w.rainChance < BAD) continue;
    const swaps: RainPlan['swaps'] = [];
    for (const s of day.stops) {
      if (!isOutdoor(s) || s.anchorId || s.kind === 'flight') continue;
      const alt = indoor
        .filter((o) => !used.has(o.id) && !onTrip.has(o.placeId ?? o.title) && km(o.location, s.location) <= 25)
        .sort((a, b) => km(a.location, s.location) - km(b.location, s.location) || (b.rating ?? 0) - (a.rating ?? 0))[0];
      if (!alt) continue;
      used.add(alt.id);
      swaps.push({
        stopId: s.id,
        stopTitle: s.title,
        alt: {
          id: `${s.id}-rain`,
          title: alt.title,
          kind: alt.kind,
          location: alt.location,
          tags: alt.tags,
          ...(alt.placeId ? { placeId: alt.placeId } : {}),
          booking: { status: 'not_needed' },
          skippedBy: [],
          ...(s.startTime ? { startTime: s.startTime } : {}),
        },
      });
    }
    if (swaps.length) out.push({ dayId: day.id, date: day.date, rainChance: w.rainChance, source: w.source, swaps });
  }
  return out;
}

/** Put a rainy-day stand-in in place of the outdoor stop. */
export function applyRainSwap(days: Day[], dayId: string, stopId: string, alt: Stop): Day[] {
  return days.map((d) => (d.id !== dayId ? d : { ...d, stops: d.stops.map((s) => (s.id === stopId ? alt : s)) }));
}

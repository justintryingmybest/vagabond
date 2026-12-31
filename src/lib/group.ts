/**
 * Planning a trip together: what each traveler tells the group (free days,
 * where they leave from, pace, interests, a must-do, a dealbreaker, a
 * budget), and how those answers are blended into one plan.
 *
 * Privacy, which the database enforces too (migration 0012):
 * - Everyone on the trip sees each other's free days, home airport, pace,
 *   interests and must-do, by name.
 * - Dealbreakers are shown to the group without names.
 * - Budgets are never shown. The group sees only the level that fits
 *   everyone (the lowest one).
 * - Before joining, someone with the invite link sees only the trip's name,
 *   rough timing and first names (invite_preview()).
 *
 * Pure functions, shared by both stores and the screens.
 */
import { daysBetween, MAX_TRIP_DAYS } from './calendar.ts';
import { addDays, isIsoDate } from './dates.ts';
import type { Budget } from './budget.ts';
import type { Day, Interest, LatLng, Stop, StopKind, Trip } from './types.ts';

export type Pace = 'relaxed' | 'balanced' | 'packed';
export const PACES: Pace[] = ['relaxed', 'balanced', 'packed'];
export const PACE_NAME: Record<Pace, string> = { relaxed: 'Relaxed', balanced: 'Balanced', packed: 'Packed' };

const ALL_INTERESTS: Interest[] = ['history', 'outdoors', 'museums', 'culinary', 'nightlife', 'art', 'shopping', 'relaxation'];

/** How an interest reads in "4 of 4 into food". */
export const INTEREST_WORD: Record<Interest, string> = {
  history: 'history',
  outdoors: 'the outdoors',
  museums: 'museums',
  culinary: 'food',
  nightlife: 'nightlife',
  art: 'art',
  shopping: 'shopping',
  relaxation: 'downtime',
};

export const MUST_DO_MAX = 120;
export const AVOID_MAX = 120;
/** Most free days one person can mark. */
export const FREE_DAYS_MAX = 120;

/** One traveler's answers. Only they (and the database) see all of it. */
export type PlanAnswers = {
  /** Days they could be away, as ISO dates. */
  freeDays: string[];
  /** Home airport code, e.g. "BOS". */
  home?: string;
  pace?: Pace;
  interests: Interest[];
  /** Shown to the group with their name. */
  mustDo?: string;
  /** Shown to the group without their name. */
  avoid?: string;
  /** Never shown to anyone else. */
  budget?: Budget;
};

/** What the group sees of one traveler. */
export type GroupPerson = {
  userId: string;
  answered: boolean;
  freeDays: string[];
  home?: string;
  pace?: Pace;
  interests: Interest[];
  mustDo?: string;
};

export type SuggestionStatus = 'open' | 'added' | 'dismissed';

/** A stop someone suggested, for the group to vote on before it goes in the plan. */
export type Suggestion = {
  id: string;
  byId: string;
  dayId: string;
  stop: SuggestedStop;
  /** A stop it would replace. */
  insteadOf?: string;
  /** People who want it. The person who suggested it counts. */
  up: string[];
  /** People who'd rather keep the plan as it is. */
  down: string[];
  status: SuggestionStatus;
  createdAt: string;
};

/** The parts of a stop a suggestion carries. */
export type SuggestedStop = {
  title: string;
  kind: StopKind;
  location: LatLng;
  tags: Interest[];
  startTime?: string;
  placeId?: string;
};

export type GroupPlan = {
  people: GroupPerson[];
  /** Dealbreakers, without names, in alphabetical order. */
  avoid: string[];
  /** The budget that fits everyone who gave one. */
  budget?: Budget;
  /** How many gave a budget. */
  budgetCount: number;
  /** The viewer's own answers, all of them. */
  mine?: PlanAnswers;
  suggestions: Suggestion[];
};

export const emptyPlan = (): GroupPlan => ({ people: [], avoid: [], budgetCount: 0, suggestions: [] });

// Cleaning ---------------------------------------------------------------------

/** One line of plain text: no control or invisible characters, single spaces. */
export function cleanLine(t: unknown, max: number): string {
  if (typeof t !== 'string') return '';
  return t
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** Answers as typed, made safe to save and show. */
export function cleanAnswers(a: Partial<PlanAnswers> | null | undefined): PlanAnswers {
  const days = Array.isArray(a?.freeDays) ? a!.freeDays.filter((d) => typeof d === 'string' && isIsoDate(d)) : [];
  const out: PlanAnswers = {
    freeDays: [...new Set(days)].sort().slice(0, FREE_DAYS_MAX),
    interests: Array.isArray(a?.interests) ? [...new Set(a!.interests.filter((i) => ALL_INTERESTS.includes(i)))] : [],
  };
  if (typeof a?.home === 'string' && /^[A-Z]{3}$/.test(a.home)) out.home = a.home;
  if (a?.pace && PACES.includes(a.pace)) out.pace = a.pace;
  const must = cleanLine(a?.mustDo, MUST_DO_MAX);
  if (must) out.mustDo = must;
  const avoid = cleanLine(a?.avoid, AVOID_MAX);
  if (avoid) out.avoid = avoid;
  if (a?.budget === 1 || a?.budget === 2 || a?.budget === 3) out.budget = a.budget;
  return out;
}

export const hasAnswered = (a: Pick<PlanAnswers, 'freeDays' | 'interests'> | undefined) =>
  !!a && (a.freeDays.length > 0 || a.interests.length > 0);

/**
 * What the group sees, from everyone's full answers. The demo uses this; in
 * the cloud the database's group_plan() does the same.
 */
export function groupView(
  members: string[],
  answers: Record<string, PlanAnswers | undefined>,
  me: string,
  suggestions: Suggestion[] = [],
): GroupPlan {
  const people = members.map((userId): GroupPerson => {
    const a = answers[userId];
    return {
      userId,
      answered: hasAnswered(a),
      freeDays: a?.freeDays ?? [],
      interests: a?.interests ?? [],
      ...(a?.home ? { home: a.home } : {}),
      ...(a?.pace ? { pace: a.pace } : {}),
      ...(a?.mustDo ? { mustDo: a.mustDo } : {}),
    };
  });
  const given = members.map((m) => answers[m]?.budget).filter((b): b is Budget => !!b);
  return {
    people,
    avoid: members.map((m) => answers[m]?.avoid).filter((x): x is string => !!x).sort((a, b) => a.localeCompare(b)),
    ...(given.length ? { budget: Math.min(...given) as Budget } : {}),
    budgetCount: given.length,
    ...(answers[me] ? { mine: answers[me] } : {}),
    suggestions,
  };
}

// Dates ------------------------------------------------------------------------

/** For each day, who is free. */
export function freeCounts(people: GroupPerson[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of people) for (const d of p.freeDays) out.set(d, [...(out.get(d) ?? []), p.userId]);
  return out;
}

export type DateWindow = {
  start: string;
  end: string;
  days: number;
  /** Free on every day of it. */
  going: string[];
  /** Answered, but not free for all of it. */
  missing: string[];
  /** Haven't added their days yet. */
  waiting: string[];
};

/**
 * The best stretches of days for the group: the most people free on every
 * day first, then the longest. With `length`, windows are exactly that long.
 * Overlapping windows aren't repeated. At most `max`.
 */
export function bestWindows(
  people: GroupPerson[],
  opts: { length?: number; max?: number; from?: string } = {},
): DateWindow[] {
  const max = opts.max ?? 3;
  const answered = people.filter((p) => p.freeDays.length);
  if (!answered.length) return [];
  const counts = freeCounts(answered);
  const dates = [...counts.keys()].filter((d) => !opts.from || d >= opts.from).sort();
  const want = opts.length ? Math.min(opts.length, MAX_TRIP_DAYS) : undefined;
  const waiting = people.filter((p) => !p.freeDays.length).map((p) => p.userId);
  const sets = new Map(answered.map((p) => [p.userId, new Set(p.freeDays)]));
  const goingFor = (start: string, days: number) =>
    answered
      .filter((p) => {
        const s = sets.get(p.userId)!;
        for (let i = 0; i < days; i++) if (!s.has(addDays(start, i))) return false;
        return true;
      })
      .map((p) => p.userId);

  const seen = new Set<string>();
  const candidates: DateWindow[] = [];
  const add = (start: string, days: number) => {
    const key = `${start}/${days}`;
    if (seen.has(key)) return;
    seen.add(key);
    const going = goingFor(start, days);
    if (!going.length) return;
    const missing = answered.map((p) => p.userId).filter((u) => !going.includes(u));
    candidates.push({ start, end: addDays(start, days - 1), days, going, missing, waiting });
  };

  // Runs of days where at least k people are free, for every k.
  for (let k = answered.length; k >= 1; k--) {
    let runStart: string | null = null;
    let prev: string | null = null;
    const flush = () => {
      if (!runStart || !prev) return;
      const len = daysBetween(runStart, prev) + 1;
      if (want) {
        for (let i = 0; i + want <= len; i++) add(addDays(runStart, i), want);
      } else if (len >= 2 || answered.length === 1) {
        add(runStart, Math.min(len, MAX_TRIP_DAYS));
      }
    };
    for (const d of dates) {
      const ok = (counts.get(d)?.length ?? 0) >= k;
      if (ok && prev && runStart && addDays(prev, 1) === d) prev = d;
      else {
        flush();
        runStart = ok ? d : null;
        prev = ok ? d : null;
      }
    }
    flush();
  }

  candidates.sort((a, b) => b.going.length - a.going.length || b.days - a.days || a.start.localeCompare(b.start));
  const picked: DateWindow[] = [];
  for (const c of candidates) {
    if (picked.length >= max) break;
    if (picked.some((p) => c.start <= p.end && p.start <= c.end)) continue;
    picked.push(c);
  }
  return picked;
}

/**
 * Give a trip new dates. Its days keep their plans, in order; extra days are
 * added empty. A shorter trip drops days from the end, but only empty ones.
 * `idBase` names added days, so the same edit gives the same ids each time.
 */
export function setTripDates(t: Trip, start: string, end: string, idBase: string): Trip {
  if (!isIsoDate(start) || !isIsoDate(end) || end < start) throw new Error('Pick a first and last day.');
  const n = daysBetween(start, end) + 1;
  if (n > MAX_TRIP_DAYS) throw new Error(`Trips can be up to ${MAX_TRIP_DAYS} days.`);
  if (t.anchor && (t.anchor.date < start || t.anchor.date > end)) {
    throw new Error(`This trip is built around ${t.anchor.title} on ${t.anchor.date}. Pick days that include it.`);
  }
  const planned = (d: Day) => d.stops.some((s) => !s.homeTravel);
  const extra = t.days.slice(n);
  if (extra.some(planned)) {
    throw new Error(`That's shorter than the plan. Move the stops off the last ${extra.length === 1 ? 'day' : `${extra.length} days`} first.`);
  }
  const days: Day[] = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(start, i);
    const d = t.days[i];
    days.push(d ? { ...d, date } : { id: `${idBase}-${i + 1}`, date, stops: [] });
  }
  const out: Trip = { ...t, startDate: start, endDate: end, days };
  delete out.roughMonth;
  return out;
}

const monthName = (iso: string) =>
  new Date(`${iso.slice(0, 7)}-01T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });

/** "sometime in April", or "dates to be picked". */
export function roughTiming(t: Pick<Trip, 'startDate' | 'roughMonth' | 'days'>): string {
  return previewTiming(t.roughMonth, t.days.length ? t.startDate : undefined);
}

/** The same, from what an invite link shows. */
export function previewTiming(roughMonth?: string, startDate?: string): string {
  if (roughMonth) return `sometime in ${monthName(roughMonth)}`;
  if (startDate) return `sometime in ${monthName(startDate)}`;
  return 'dates to be picked';
}

// Blending ---------------------------------------------------------------------

/** Interests by how many people picked them, most first. */
export function interestCounts(people: GroupPerson[]): { interest: Interest; count: number }[] {
  const counts = new Map<Interest, number>();
  for (const p of people) for (const i of p.interests) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts.entries()]
    .map(([interest, count]) => ({ interest, count }))
    .sort((a, b) => b.count - a.count || ALL_INTERESTS.indexOf(a.interest) - ALL_INTERESTS.indexOf(b.interest));
}

/** The interests to plan for: picked by at least half of those who answered, or the top two. */
export function blendedInterests(people: GroupPerson[]): Interest[] {
  const answered = people.filter((p) => p.interests.length);
  const counts = interestCounts(answered);
  const half = Math.ceil(answered.length / 2);
  const shared = counts.filter((c) => c.count >= half).map((c) => c.interest);
  return shared.length ? shared : counts.slice(0, 2).map((c) => c.interest);
}

/** The pace most people asked for, and how many. */
export function groupPace(people: GroupPerson[]): { pace: Pace; count: number; of: number } | undefined {
  const asked = people.filter((p) => p.pace);
  if (!asked.length) return undefined;
  const best = PACES.map((pace) => ({ pace, count: asked.filter((p) => p.pace === pace).length })).sort(
    (a, b) => b.count - a.count,
  )[0];
  return { ...best, of: asked.length };
}

const STOP_WORDS = new Set(['the', 'and', 'trip', 'tour', 'tours', 'day', 'visit', 'with', 'some', 'into', 'from', 'that', 'this', 'there', 'place', 'least', 'once']);

const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

/** Does a stop look like someone's must-do? "Sintra day trip" matches "Sintra day tour". */
export function matchesMustDo(mustDo: string, title: string): boolean {
  const want = words(mustDo);
  if (!want.length) return false;
  const have = new Set(words(title));
  return want.some((w) => have.has(w));
}

export type Reason = { label: string; tone: 'tint' | 'warning' | 'success' | 'neutral' };

const INTEREST_ICON: Record<Interest, string> = {
  history: '🏛',
  outdoors: '🌿',
  museums: '🖼',
  culinary: '🍴',
  nightlife: '🌙',
  art: '🎨',
  shopping: '🛍',
  relaxation: '☀️',
};

/**
 * Why a stop is in the plan, for the group: whose must-do it is, and how many
 * people are into what it's about. Flights, transit and stays have none.
 */
export function stopReasons(stop: Stop, people: GroupPerson[], name: (id: string) => string): Reason[] {
  if (stop.kind === 'flight' || stop.kind === 'transit' || stop.kind === 'lodging' || stop.homeTravel) return [];
  const out: Reason[] = [];
  for (const p of people) {
    if (p.mustDo && matchesMustDo(p.mustDo, stop.title)) {
      const n = name(p.userId);
      out.push({ label: `★ ${n === 'You' ? 'Your' : `${n}’s`} must-do`, tone: 'warning' });
    }
  }
  const answered = people.filter((p) => p.interests.length);
  if (answered.length >= 2) {
    let best: { interest: Interest; count: number } | undefined;
    for (const tag of stop.tags) {
      const count = answered.filter((p) => p.interests.includes(tag)).length;
      if (!best || count > best.count) best = { interest: tag, count };
    }
    if (best && best.count >= 2) {
      out.push({
        label: `${INTEREST_ICON[best.interest]} ${best.count} of ${answered.length} into ${INTEREST_WORD[best.interest]}`,
        tone: 'tint',
      });
    }
  }
  return out;
}

// Suggestions and splits ---------------------------------------------------------

/** The stop a suggestion becomes. */
export function stopFromSuggestion(s: Suggestion, id: string): Stop {
  return {
    id,
    title: s.stop.title,
    kind: s.stop.kind,
    location: s.stop.location,
    tags: s.stop.tags,
    ...(s.stop.startTime ? { startTime: s.stop.startTime } : {}),
    ...(s.stop.placeId ? { placeId: s.stop.placeId } : {}),
    booking: { status: 'not_needed' },
    skippedBy: [],
  };
}

/** Open suggestions to replace a stop, where some want it and some want to keep the plan. */
export function splitSuggestions(t: Trip, suggestions: Suggestion[]): Suggestion[] {
  const ids = new Set(t.days.flatMap((d) => d.stops.map((s) => s.id)));
  return suggestions.filter((s) => s.status === 'open' && s.insteadOf && ids.has(s.insteadOf) && s.up.length && s.down.length);
}

/** Put a suggestion in the plan: in place of the stop it replaces, or at the end of its day. */
export function addSuggestion(t: Trip, s: Suggestion, id: string): Trip {
  const stop = stopFromSuggestion(s, id);
  const dayId = t.days.some((d) => d.id === s.dayId) ? s.dayId : t.days[0]?.id;
  return {
    ...t,
    days: t.days.map((d) => {
      if (s.insteadOf && d.stops.some((x) => x.id === s.insteadOf)) {
        return { ...d, stops: d.stops.map((x) => (x.id === s.insteadOf ? { ...stop, startTime: stop.startTime ?? x.startTime } : x)) };
      }
      if (!s.insteadOf || !t.days.some((dd) => dd.stops.some((x) => x.id === s.insteadOf))) {
        return d.id === dayId ? { ...d, stops: [...d.stops, stop] } : d;
      }
      return d;
    }),
  };
}

/**
 * Split up: keep the stop and add the suggestion beside it. People who
 * wanted the suggestion skip the original, and people who wanted to keep the
 * plan skip the suggestion. Everyone else keeps both and can choose later.
 */
export function splitUp(t: Trip, s: Suggestion, id: string): Trip {
  if (!s.insteadOf) return addSuggestion(t, s, id);
  return {
    ...t,
    days: t.days.map((d) => {
      const at = d.stops.findIndex((x) => x.id === s.insteadOf);
      if (at < 0) return d;
      const original = d.stops[at];
      const kept = { ...original, skippedBy: [...new Set([...original.skippedBy, ...s.up])] };
      const added = { ...stopFromSuggestion(s, id), startTime: s.stop.startTime ?? original.startTime, skippedBy: [...s.down] };
      return { ...d, stops: [...d.stops.slice(0, at), kept, added, ...d.stops.slice(at + 1)] };
    }),
  };
}

/** Start a quick vote for the group. Options are trimmed; blanks and repeats are dropped. */
export function startVote(t: Trip, v: { id: string; question: string; options: string[]; dayId?: string; by: string }): Trip {
  const labels = [...new Set(v.options.map((o) => cleanLine(o, 80)).filter(Boolean))].slice(0, 4);
  const question = cleanLine(v.question, 120);
  if (!question) throw new Error('Write a question first.');
  if (labels.length < 2) throw new Error('Give at least two options.');
  return {
    ...t,
    votes: [
      ...t.votes,
      {
        id: v.id,
        question,
        ...(v.dayId ? { dayId: v.dayId } : {}),
        createdById: v.by,
        closed: false,
        options: labels.map((label, i) => ({ id: `${v.id}-${i + 1}`, label, voterIds: [] })),
      },
    ],
  };
}

export const closeVote = (t: Trip, voteId: string): Trip => ({
  ...t,
  votes: t.votes.map((v) => (v.id === voteId ? { ...v, closed: true } : v)),
});

// Changes since you last looked -----------------------------------------------------

export type Snapshot = { stops: string[]; votes: number; suggestions: string[]; dates: string };

export function snapshotOf(t: Trip, suggestions: Suggestion[]): Snapshot {
  return {
    stops: t.days.flatMap((d) => d.stops.filter((s) => !s.homeTravel).map((s) => s.id)),
    votes: t.votes.reduce((n, v) => n + v.options.reduce((m, o) => m + o.voterIds.length, 0), 0)
      + suggestions.reduce((n, s) => n + s.up.length + s.down.length, 0),
    suggestions: suggestions.map((s) => s.id),
    dates: `${t.startDate}/${t.endDate}/${t.days.length}`,
  };
}

/** What changed since the viewer's last look, as short phrases. */
export function changesSince(
  before: Snapshot | undefined,
  t: Trip,
  suggestions: Suggestion[],
  me: string,
  name: (id: string) => string,
): string[] {
  if (!before) return [];
  const now = snapshotOf(t, suggestions);
  const out: string[] = [];
  if (before.dates !== now.dates) out.push('dates changed');
  const added = now.stops.filter((s) => !before.stops.includes(s)).length;
  const removed = before.stops.filter((s) => !now.stops.includes(s)).length;
  if (added) out.push(`${added} ${added === 1 ? 'stop' : 'stops'} added`);
  if (removed) out.push(`${removed} ${removed === 1 ? 'stop' : 'stops'} removed`);
  const fresh = suggestions.filter((s) => !before.suggestions.includes(s.id) && s.byId !== me);
  const by = [...new Set(fresh.map((s) => name(s.byId)))];
  if (fresh.length) out.push(`${by.join(' and ')} suggested ${fresh.length === 1 ? 'a stop' : `${fresh.length} stops`}`);
  const votes = now.votes - before.votes;
  if (votes > 0) out.push(`${votes} new ${votes === 1 ? 'vote' : 'votes'}`);
  return out;
}

/** A first name, for people who haven't joined yet. */
export const firstName = (name: string) => cleanLine(name, 60).split(' ')[0] || 'Someone';

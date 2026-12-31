/**
 * Featured trips at the top of Discover. The list itself is in
 * src/data/featured.ts; this file only orders it for a person's interests
 * and says why each trip is there.
 *
 * Every featured trip is always shown. Interests change the order and the
 * reason on the card, never whether a trip appears.
 */
import type { Interest } from './types.ts';

export type FeaturedEntry = {
  /** Id of a published trip in the trip list. */
  tripId: string;
  /** Cover photo, a site path like the ones in Stop.photos ("/trips/<folder>/<name>.jpg"). */
  cover: string;
  /** One line about the trip, shown under the title. */
  blurb: string;
  /** What the trip is best for, strongest first. */
  goodFor: Interest[];
  /** Short place name for its pin on the Plan map, e.g. "Croatia". */
  place?: string;
};

export const INTERESTS: Interest[] = ['history', 'outdoors', 'museums', 'culinary', 'nightlife', 'art', 'shopping', 'relaxation'];

export const INTEREST_LABEL: Record<Interest, string> = {
  history: 'History',
  outdoors: 'Outdoors',
  museums: 'Museums',
  culinary: 'Food',
  nightlife: 'Nightlife',
  art: 'Art',
  shopping: 'Shopping',
  relaxation: 'Slow days',
};

/** "For your love of ___" */
const LOVE_OF: Record<Interest, string> = {
  history: 'history',
  outdoors: 'the outdoors',
  museums: 'museums',
  culinary: 'good food',
  nightlife: 'nightlife',
  art: 'art',
  shopping: 'shopping',
  relaxation: 'slow days',
};

/** How well a trip fits: a trip's first strength counts 1, its second 1/2, its third 1/3, and so on. */
export function fitScore(entry: FeaturedEntry, interests: readonly Interest[]): number {
  let score = 0;
  entry.goodFor.forEach((g, i) => {
    if (interests.includes(g)) score += 1 / (i + 1);
  });
  return score;
}

export type RankedFeature = { entry: FeaturedEntry; reason: string; matched: Interest | null };

/**
 * Order the featured trips for these interests. Ties keep the list's own
 * order, so with no interests picked the list order is the default.
 */
export function rankFeatured(entries: readonly FeaturedEntry[], interests: readonly Interest[]): RankedFeature[] {
  return entries
    .map((entry, i) => ({ entry, i, score: fitScore(entry, interests) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ entry }) => {
      const matched = entry.goodFor.find((g) => interests.includes(g)) ?? null;
      return { entry, matched, reason: matched ? `For your love of ${LOVE_OF[matched]}` : goodForLine(entry) };
    });
}

/** "Great for history and nightlife", from the trip's top two strengths. */
export function goodForLine(entry: FeaturedEntry): string {
  const top = entry.goodFor.slice(0, 2).map((g) => LOVE_OF[g].replace(/^the /, ''));
  return top.length ? `Great for ${top.join(' and ')}` : 'A favorite trip';
}

// The visitor's picks, kept on the device -----------------------------------------

export const VISITOR_INTERESTS_KEY = 'tripfork.visitor-interests.v1';

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function storage(): KV | null {
  try {
    const s = (globalThis as { localStorage?: KV }).localStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

/** Read stored picks. Anything that isn't a known interest is dropped. Null if never picked. */
export function readInterests(raw: string | null): Interest[] | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return null;
    return [...new Set(v.filter((x): x is Interest => INTERESTS.includes(x as Interest)))];
  } catch {
    return null;
  }
}

export function loadVisitorInterests(): Interest[] | null {
  try {
    return readInterests(storage()?.getItem(VISITOR_INTERESTS_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveVisitorInterests(interests: Interest[]): void {
  try {
    storage()?.setItem(VISITOR_INTERESTS_KEY, JSON.stringify(interests));
  } catch {
    // Unavailable: the picks still work for this visit.
  }
}

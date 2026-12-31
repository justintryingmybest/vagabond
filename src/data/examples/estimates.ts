/**
 * Rough cost estimates for the example trips, written by TripFork (not what
 * Justin paid: the sample tickets' prices are round placeholders and stay
 * private). Typical prices for the season, per person unless marked group.
 * The made-up sample trips get the same
 * treatment. Stops left out have no sensible public price (time with family, the wedding).
 */
import type { CostEstimate, Trip } from '@/lib/types';

type Row = [low: number, high?: number, per?: 'group'];

const TABLE: Record<string, { currency: string; rows: Record<string, Row> }> = {
  croatia: {
    currency: 'EUR',
    rows: {
      hr2b: [150, 250, 'group'],
      hr2c: [20, 30, 'group'],
      hr4a: [20, 30, 'group'],
      hr4b: [100, 200],
      hr4c: [300, 500, 'group'],
      hr5a: [0, 20],
      hr5b: [40, 50],
      hr6a: [90, 130],
      hr7a: [15, 30],
      hr7b: [200, 350, 'group'],
      hr7c: [10, 15],
      hr7d: [30, 60],
      hr8a: [90, 130],
      hr8b: [20, 40],
      hr9a: [40, 60],
      hr9b: [300, 550, 'group'],
      hr10a: [50, 90],
      hr10b: [0],
      hr10c: [3, 6],
      hr10d: [10, 20],
      hr11a: [35, 40],
      hr11b: [20, 50],
      hr11c: [20, 35],
    },
  },
  croatiaUsd: { currency: 'USD', rows: { hr1a: [450, 800], hr12a: [400, 800] } },
  germany: {
    currency: 'EUR',
    rows: {
      de2b: [20, 60],
      de2c: [0, 8],
      de2d: [10, 20],
      de3b: [40, 90],
      de6b: [30, 70],
      de6c: [0, 7],
      de6d: [25, 45],
      de7a: [80, 120],
      de7b: [20, 25],
      de8a: [0],
      de8b: [40, 90],
      de9a: [40, 100],
      de10a: [15, 30],
      de10b: [40, 120],
    },
  },
  germanyUsd: { currency: 'USD', rows: { de1a: [400, 800], de11a: [400, 800] } },
  california: {
    currency: 'USD',
    rows: {
      ca1a: [150, 350],
      ca1b: [250, 400, 'group'],
      ca1c: [0, 30],
      ca1d: [0],
      ca2a: [0, 10],
      ca2b: [35, 40],
      ca2c: [30, 60],
      ca3a: [30, 50, 'group'],
      ca3b: [35, undefined, 'group'],
      ca3c: [150, 300, 'group'],
      ca3d: [30, 60],
      ca4a: [30, 50, 'group'],
      ca4b: [0, 20],
      ca4c: [0],
      ca4d: [0, 15],
      ca4e: [400, 700, 'group'],
      ca5a: [150, 400],
      ca5b: [200, 450],
    },
  },
};

/** The made-up sample trips by other travelers (src/data/seed.ts). */
const SAMPLES: typeof TABLE = {
  lisbon: {
    currency: 'EUR',
    rows: {
      s2: [15], s3: [25, 45], s4: [11], s5: [2, 5], s6: [60, 90], s7: [15, 35],
      la1a: [0], la1b: [3, 5], la1c: [15, 30], la2a: [18], la2b: [10], la3a: [0, 25], la3b: [0, 10],
    },
  },
  oktoberfest: {
    currency: 'EUR',
    rows: { ok1a: [0, 7], ok1b: [12, 25], ok1c: [25, 45], ok2a: [40, 90], ok2b: [0, 7], ok3a: [0], ok3b: [15] },
  },
  primavera: {
    currency: 'EUR',
    rows: { pr1a: [0, 15], pr1b: [10, 25], pr2a: [0], pr2b: [150, 300], pr3a: [26, 40], pr3b: [0] },
  },
  kyoto: {
    currency: 'JPY',
    rows: { k1a: [500], k1b: [1500, 4000], k1c: [0], k2a: [0], k2b: [0] },
  },
};

const ESTIMATES = new Map<string, CostEstimate>(
  [...Object.values(TABLE), ...Object.values(SAMPLES)].flatMap(({ currency, rows }) =>
    Object.entries(rows).map(([id, [low, high, per]]): [string, CostEstimate] => [
      id,
      { lowCents: low * 100, ...(high !== undefined && high > low ? { highCents: high * 100 } : {}), currency, per: per ?? 'person' },
    ]),
  ),
);

/** The example trip with TripFork's estimates on its stops. */
export function withEstimates(trip: Trip): Trip {
  return {
    ...trip,
    days: trip.days.map((d) => ({
      ...d,
      stops: d.stops.map((s) => {
        const cost = ESTIMATES.get(s.id);
        return cost && !s.cost ? { ...s, cost } : s;
      }),
    })),
  };
}

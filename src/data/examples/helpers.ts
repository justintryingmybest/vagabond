/** Shared builders for the example trips in this folder. See croatia.ts for the rules. */
import type { Booking, Stop } from '@/lib/types';

export const JUSTIN = 'u-justin';

export const stop = (s: Partial<Stop> & Pick<Stop, 'id' | 'title' | 'kind' | 'location'>): Stop => ({
  tags: [],
  booking: { status: 'not_needed' },
  skippedBy: [],
  ...s,
});

/** A sample ticket: clearly fake code, round placeholder price, paid by the author. */
export const sampleTicket = (code: string, provider: string, price: number, currency: string, url?: string): Booking => ({
  status: 'booked',
  ownerId: JUSTIN,
  paidById: JUSTIN,
  provider,
  url,
  confirmationCode: `SAMPLE-${code}`,
  priceCents: price * 100,
  currency,
});

/** "From the list" note for ideas the traveler had but may not have reached. */
export const IDEA = 'From the to-do list for this city; a good fit if you have time.';

/** Turns a place page into a trip stop. */
import type { PlaceDetails } from '@/integrations';

import { uuid } from './trip-ops';
import type { Stop, StopKind } from './types';

const KIND: Record<PlaceDetails['category'], StopKind> = {
  restaurant: 'food',
  cafe: 'food',
  market: 'food',
  bar: 'food',
  sight: 'place',
  museum: 'place',
  park: 'place',
  tour: 'excursion',
};

export function stopFromPlace(p: PlaceDetails): Stop {
  return {
    id: `s-${uuid()}`,
    title: p.name,
    kind: KIND[p.category],
    location: p.location,
    tags: p.tags,
    skippedBy: [],
    placeId: p.id,
    // A tour's listed price is a public estimate, so people who fork know roughly what it costs.
    ...(p.priceCents && p.currency ? { cost: { lowCents: p.priceCents, currency: p.currency, per: 'person' as const } } : {}),
    booking: p.bookingUrl
      ? { status: 'to_book', url: p.bookingUrl, provider: p.provider, priceCents: p.priceCents, currency: p.currency }
      : { status: 'not_needed' },
  };
}


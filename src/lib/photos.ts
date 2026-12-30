/**
 * Stop photos. A trip document can be written by anyone who publishes a
 * trip, so a photo entry is untrusted text: only images that ship with the
 * site itself ("/trips/<folder>/<name>.jpg") are shown for now. That keeps
 * public pages from loading tracking pixels or other people's hosts. When
 * travelers can upload photos, allow the upload bucket's https origin here.
 */
import type { Trip } from './types';

const SITE_PHOTO = /^\/trips\/[a-z0-9-]{1,40}\/[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp)$/;

/** The address to load a stop photo from, or null if it isn't allowed. */
export function photoSrc(raw: unknown, site: string): string | null {
  if (typeof raw !== 'string' || !SITE_PHOTO.test(raw)) return null;
  return `${site}${raw}`;
}

/** Every allowed photo in the trip, in trip order, with the stop it belongs to. */
export function tripPhotos(trip: Pick<Trip, 'days'>, site: string): { stopId: string; src: string }[] {
  const out: { stopId: string; src: string }[] = [];
  for (const d of trip.days)
    for (const s of d.stops)
      for (const p of Array.isArray(s.photos) ? s.photos : []) {
        const src = photoSrc(p, site);
        if (src) out.push({ stopId: s.id, src });
      }
  return out;
}

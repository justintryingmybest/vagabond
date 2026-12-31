/**
 * Stop photos. A trip document can be written by anyone who publishes a
 * trip, so a photo entry is untrusted text. Only two kinds are shown, which
 * keeps public pages from loading tracking pixels or other people's hosts:
 * - images that ship with the site itself: "/trips/<folder>/<name>.jpg";
 * - photos travelers uploaded to our own storage bucket (src/lib/photo-upload.ts):
 *   "upload/<user id>/<photo id>.jpg", loaded from `uploads`, the bucket's
 *   public address (photoUploadsBase in src/lib/supabase-config.ts).
 */
import type { Trip } from './types';

const SITE_PHOTO = /^\/trips\/[a-z0-9-]{1,40}\/[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp)$/;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UPLOAD_PHOTO = new RegExp(`^upload/(${UUID}/${UUID}\\.jpg)$`);

/** True for a photo entry in one of the two allowed forms. */
export const isPhotoRef = (raw: unknown): raw is string =>
  typeof raw === 'string' && (SITE_PHOTO.test(raw) || UPLOAD_PHOTO.test(raw));

/** The entry saved in a trip for an uploaded photo at `path` ("<user id>/<photo id>.jpg") in the bucket. */
export const uploadRef = (path: string) => `upload/${path}`;

/** The bucket path of an uploaded photo entry, or null. */
export function uploadPath(raw: unknown): string | null {
  const m = typeof raw === 'string' ? UPLOAD_PHOTO.exec(raw) : null;
  return m ? m[1] : null;
}

/**
 * The address to load a stop photo from, or null if it isn't allowed.
 * `uploads` is the bucket's public address ending in "/"; leave it empty
 * (no Supabase) and uploaded photos aren't shown.
 */
export function photoSrc(raw: unknown, site: string, uploads = ''): string | null {
  if (typeof raw !== 'string') return null;
  if (SITE_PHOTO.test(raw)) return `${site}${raw}`;
  const path = uploadPath(raw);
  return path && /^https:\/\/[^/]+\/.*\/$/.test(uploads) ? `${uploads}${path}` : null;
}

/**
 * Every allowed photo in the trip, in trip order, with the stop it belongs
 * to and its saved entry (`ref`). Pass `uploads` to include uploaded photos
 * (e.g. from an imported trip).
 */
export function tripPhotos(trip: Pick<Trip, 'days'>, site: string, uploads = ''): { stopId: string; src: string; ref: string }[] {
  const out: { stopId: string; src: string; ref: string }[] = [];
  for (const d of trip.days)
    for (const s of d.stops)
      for (const p of Array.isArray(s.photos) ? s.photos : []) {
        const src = photoSrc(p, site, uploads);
        if (src) out.push({ stopId: s.id, src, ref: p });
      }
  return out;
}

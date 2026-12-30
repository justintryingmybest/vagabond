/**
 * Recap images are drawn in the browser for now (see recap-image.web.ts).
 * The iPhone app will hand them to Instagram and TikTok natively later.
 */
import type { Trip } from './types';

export type RecapKind = 'story' | 'sticker';

export type RecapInput = {
  kind: RecapKind;
  trip: Trip;
  handle: string;
  link: string;
  photos: Blob[];
  showCost: boolean;
};

export const MAX_STORY_PHOTOS = 6;

export const recapSupported = false;

export async function renderRecap(_input: RecapInput): Promise<Blob | null> {
  return null;
}

export async function shareImage(_blob: Blob, _filename: string): Promise<string> {
  return 'Sharing images is coming to the iPhone app.';
}

export function saveImage(_blob: Blob, _filename: string) {}

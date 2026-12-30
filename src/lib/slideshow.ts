/** Photo order for a featured card's slideshow: the cover first, then the trip's own photos in trip order. */
export const MAX_SLIDES = 8;

export function slideshowPhotos(cover: string | null, tripPhotos: readonly string[], max = MAX_SLIDES): string[] {
  const out: string[] = [];
  for (const p of cover ? [cover, ...tripPhotos] : tripPhotos) {
    if (out.length >= max) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

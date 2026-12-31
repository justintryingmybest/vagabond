/** Choosing an itinerary file is web only for now; on iOS people paste the text. */
export const canPickTextFile = false;

export async function pickTextFile(): Promise<string | null> {
  return null;
}

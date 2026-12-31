/**
 * Lets the traveler pick one photo on iOS and returns it as a fresh JPEG,
 * at most 1600 px on its long side. Redrawing drops the original's EXIF
 * (GPS location, phone details); src/lib/jpeg-clean.ts then strips anything
 * left before upload. Returns null when they cancel.
 */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const LONG_SIDE = 1600;

export async function pickPhotoJpeg(): Promise<Uint8Array | null> {
  const res = await launchImageLibraryAsync({ mediaTypes: ['images'], exif: false, quality: 1 });
  if (res.canceled || !res.assets?.length) return null;
  return assetToJpeg(res.assets[0]);
}

/** Redraws one picked photo as a fresh JPEG with no metadata. Also used for importing a trip's photos. */
export async function assetToJpeg(a: { uri: string; width: number; height: number }): Promise<Uint8Array> {
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > LONG_SIDE) {
    ctx.resize(a.width >= a.height ? { width: LONG_SIDE } : { height: LONG_SIDE });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const buf = await (await fetch(out.uri)).arrayBuffer();
  return new Uint8Array(buf);
}

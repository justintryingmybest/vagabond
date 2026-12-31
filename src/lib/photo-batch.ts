/**
 * Picks the photos of a past trip on iOS, reading when and where each was
 * taken on the device (src/lib/exif.ts). The photos are redrawn as fresh
 * JPEGs, without any metadata, only when they're saved.
 */
import { launchImageLibraryAsync } from 'expo-image-picker';

import { nativeFacts } from './exif';
import type { ImportPhoto } from './import-trip';
import { assetToJpeg } from './photo-pick';

export type PickedPhoto = ImportPhoto & {
  /** Shown in the review screen. Stays on the device. */
  preview: string;
  /** The photo as a JPEG with no metadata, ready for upload. */
  jpeg: () => Promise<Uint8Array>;
};

export async function pickTripPhotos(max: number): Promise<PickedPhoto[]> {
  const res = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: max,
    exif: true,
    quality: 1,
  });
  if (res.canceled || !res.assets?.length) return [];
  return res.assets.slice(0, max).map((a, i) => ({
    id: `p${Date.now()}-${i}`,
    ...nativeFacts(a.exif),
    preview: a.uri,
    jpeg: () => assetToJpeg(a),
  }));
}

/** Nothing to free on iOS. */
export function releasePhotos(_photos: PickedPhoto[]): void {}

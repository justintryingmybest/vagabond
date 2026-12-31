/**
 * Picks the photos of a past trip in the browser, reading when and where
 * each was taken from the file on the device (src/lib/exif.ts). Browsers on
 * iPhone often remove the location, and sometimes the time, so both are
 * optional. The photos are redrawn as fresh JPEGs, without any metadata,
 * only when they're saved.
 */
import { readJpegFacts } from './exif';
import type { ImportPhoto } from './import-trip';
import { redraw } from './photo-pick.web';

export type PickedPhoto = ImportPhoto & {
  /** Shown in the review screen. Stays on the device. */
  preview: string;
  /** The photo as a JPEG with no metadata, ready for upload. */
  jpeg: () => Promise<Uint8Array>;
};

/** EXIF sits at the start of a JPEG; this is plenty. */
const HEAD_BYTES = 256 * 1024;

export function pickTripPhotos(max: number): Promise<PickedPhoto[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
    input.addEventListener('cancel', () => resolve([]));
    input.addEventListener('change', async () => {
      const files = [...(input.files ?? [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)).slice(0, max);
      const out = await Promise.all(
        files.map(async (file, i): Promise<PickedPhoto> => {
          const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
          return {
            id: `p${Date.now()}-${i}`,
            ...readJpegFacts(head),
            preview: URL.createObjectURL(file),
            jpeg: () => redraw(file),
          };
        }),
      );
      resolve(out);
    });
    input.click();
  });
}

export function releasePhotos(photos: PickedPhoto[]): void {
  for (const p of photos) if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview);
}

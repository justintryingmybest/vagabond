/**
 * Lets the traveler pick one photo in the browser and returns it as a fresh
 * JPEG drawn on a canvas, at most 1600 px on its long side. Drawing keeps
 * only the pixels (turned upright), so EXIF such as GPS location never
 * leaves the device; src/lib/jpeg-clean.ts checks again before upload.
 * Returns null when they cancel.
 */
const LONG_SIDE = 1600;
const MAX_BYTES = 1_500_000;

export function pickPhotoJpeg(): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      redraw(file).then(resolve, () => reject(new Error('Couldn’t read that photo. Try a JPEG or PNG.')));
    });
    input.click();
  });
}

/** Redraws one picked file as a fresh JPEG with no metadata. Also used for importing a trip's photos. */
export async function redraw(file: Blob): Promise<Uint8Array> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, LONG_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (!blob) throw new Error('Encode failed');
    if (blob.size <= MAX_BYTES || q === 0.55) return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error('Unreachable');
}

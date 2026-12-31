/**
 * Removes everything from a JPEG except the picture itself: EXIF (which holds
 * GPS location, the phone's make and serial, and the time taken), XMP, IPTC,
 * ICC profiles, thumbnails and comments. Every photo a traveler uploads goes
 * through this right before it leaves their device, after it has already
 * been redrawn, so nothing personal rides along even if the redraw kept some.
 *
 * Pure and dependency-free, so it runs the same on the web and on iOS.
 */

/** Thrown when the bytes aren't a JPEG we can safely clean. Nothing gets uploaded then. */
export class NotCleanableJpeg extends Error {}

// Markers kept before the image data. Everything else (APP1 to APP15: EXIF,
// XMP, ICC, IPTC, Adobe; COM comments; anything unknown) is dropped.
const KEEP = new Set([
  0xe0, // APP0, JFIF header (no personal data, helps some viewers)
  0xdb, // DQT, quantization tables
  0xc4, // DHT, Huffman tables
  0xdd, // DRI, restart interval
  0xcc, // DAC, arithmetic coding
  // SOF0 to SOF15 (frame headers), except DHT/JPG/DAC
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

const SOI = 0xd8;
const SOS = 0xda;
const EOI = 0xd9;

/** The JPEG with only what's needed to show it. Throws NotCleanableJpeg on anything else. */
export function stripJpegMetadata(input: Uint8Array): Uint8Array {
  const b = input;
  if (b.length < 4 || b[0] !== 0xff || b[1] !== SOI) throw new NotCleanableJpeg('Not a JPEG');
  const out: number[] = [0xff, SOI];
  const parts: Uint8Array[] = [];
  let i = 2;
  for (;;) {
    if (i >= b.length) throw new NotCleanableJpeg('Ended before the image data');
    if (b[i] !== 0xff) throw new NotCleanableJpeg('Broken segment');
    // Any number of 0xFF fill bytes may come before a marker.
    while (i < b.length && b[i] === 0xff) i++;
    if (i >= b.length) throw new NotCleanableJpeg('Ended before the image data');
    const marker = b[i++];
    if (marker === EOI) throw new NotCleanableJpeg('No image data');
    // Standalone markers have no length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 2 > b.length) throw new NotCleanableJpeg('Broken segment');
    const len = (b[i] << 8) | b[i + 1];
    if (len < 2 || i + len > b.length) throw new NotCleanableJpeg('Broken segment');
    if (marker === SOS) {
      // The scan header and everything after it is the picture. Later
      // markers inside it (more scans, restarts, EOI) belong to the image;
      // anything after EOI is dropped.
      const head = Uint8Array.from(out);
      parts.push(head, Uint8Array.of(0xff, SOS), b.subarray(i, endOfImage(b, i)));
      return concat(parts);
    }
    if (KEEP.has(marker)) out.push(0xff, marker, ...b.subarray(i, i + len));
    i += len;
  }
}

/**
 * Where the image ends: just after the last EOI marker. Progressive JPEGs
 * have more segments between scans (DHT, SOS, even APPn in theory); those
 * other than tables and scans are dropped too.
 */
function endOfImage(b: Uint8Array, from: number): number {
  for (let j = b.length - 2; j >= from; j--) if (b[j] === 0xff && b[j + 1] === EOI) return j + 2;
  throw new NotCleanableJpeg('No end of image');
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** True when the JPEG has no metadata segments left before its image data. Used as a last check before upload. */
export function hasNoMetadata(b: Uint8Array): boolean {
  if (b[0] !== 0xff || b[1] !== SOI) return false;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return false;
    const marker = b[i + 1];
    if (marker === SOS) return !containsMetadataAfterScan(b, i);
    if (!KEEP.has(marker)) return false;
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return false;
}

/**
 * Scans can be followed by more segments in progressive JPEGs. Look for an
 * APPn or COM marker there (0xFF then a marker byte; inside scan data 0xFF is
 * always followed by 0x00 or a restart marker, so this can't misfire on pixels).
 */
function containsMetadataAfterScan(b: Uint8Array, from: number): boolean {
  for (let j = from; j + 1 < b.length; j++) {
    if (b[j] !== 0xff) continue;
    const m = b[j + 1];
    if ((m >= 0xe1 && m <= 0xef) || m === 0xfe) return true;
  }
  return false;
}

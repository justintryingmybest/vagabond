/**
 * Reads when and where a photo was taken, on the traveler's own device, so a
 * past trip can be laid out from their camera roll. Only two things are read:
 * the capture time and the GPS position. Nothing here is saved or sent: the
 * photo itself is redrawn and stripped of all metadata before any upload
 * (src/lib/photo-pick.ts, src/lib/jpeg-clean.ts), and the position only
 * places a rounded pin the traveler reviews first (src/lib/import-trip.ts).
 *
 * Works without either: many browsers drop location from picked photos.
 */
import type { LatLng } from './types.ts';

export type PhotoFacts = {
  /** Local capture time as "YYYY-MM-DDTHH:MM", as the camera's clock showed it. */
  takenAt?: string;
  gps?: LatLng;
};

const DATE_TAGS = [0x9003, 0x9004, 0x0132]; // DateTimeOriginal, DateTimeDigitized, DateTime

/** Capture time and position from a JPEG's EXIF block. Never throws; returns {} for anything it can't read. */
export function readJpegFacts(bytes: Uint8Array): PhotoFacts {
  try {
    const tiff = findExif(bytes);
    return tiff ? readTiff(bytes, tiff) : {};
  } catch {
    return {};
  }
}

/** Start of the TIFF header inside the JPEG's APP1 "Exif" segment. */
function findExif(b: Uint8Array): number | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xd9 || marker === 0xda) return null; // end of image, or start of pixel data
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return null;
    if (marker === 0xe1 && i + 10 <= b.length && ascii(b, i + 4, 6) === 'Exif\0\0') return i + 10;
    i += 2 + len;
  }
  return null;
}

function readTiff(b: Uint8Array, t: number): PhotoFacts {
  const little = ascii(b, t, 2) === 'II';
  if (!little && ascii(b, t, 2) !== 'MM') return {};
  const u16 = (o: number) => {
    if (o + 2 > b.length) throw new Error('short');
    return little ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1];
  };
  const u32 = (o: number) => {
    if (o + 4 > b.length) throw new Error('short');
    return little
      ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
      : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  };
  type Entry = { type: number; count: number; at: number };
  const ifd = (offset: number): Map<number, Entry> => {
    const out = new Map<number, Entry>();
    const start = t + offset;
    const n = u16(start);
    if (n > 500) return out;
    for (let k = 0; k < n; k++) {
      const e = start + 2 + k * 12;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 0;
      const at = size * count <= 4 ? e + 8 : t + u32(e + 8);
      out.set(u16(e), { type, count, at });
    }
    return out;
  };
  const text = (e?: Entry) => (e && e.type === 2 ? ascii(b, e.at, Math.min(e.count, 40)).replace(/\0.*$/s, '') : '');
  const rational = (o: number) => {
    const den = u32(o + 4);
    return den ? u32(o) / den : NaN;
  };

  const ifd0 = ifd(u32(t + 4));
  const exifAt = ifd0.get(0x8769);
  const gpsAt = ifd0.get(0x8825);
  const sub = exifAt ? ifd(u32(exifAt.at)) : new Map<number, Entry>();

  const facts: PhotoFacts = {};
  for (const tag of DATE_TAGS) {
    const when = toLocalStamp(text(sub.get(tag) ?? ifd0.get(tag)));
    if (when) {
      facts.takenAt = when;
      break;
    }
  }
  if (gpsAt) {
    const g = ifd(u32(gpsAt.at));
    const coord = (valTag: number, refTag: number, neg: string) => {
      const v = g.get(valTag);
      if (!v || v.type !== 5 || v.count < 3) return NaN;
      const deg = rational(v.at) + rational(v.at + 8) / 60 + rational(v.at + 16) / 3600;
      return text(g.get(refTag)).toUpperCase().startsWith(neg) ? -deg : deg;
    };
    const lat = coord(2, 1, 'S');
    const lng = coord(4, 3, 'W');
    if (validSpot(lat, lng)) facts.gps = { lat, lng };
  }
  return facts;
}

/**
 * Capture time and position from the EXIF object Expo's image picker gives
 * on iOS ("{GPS}" with Latitude/LatitudeRef) and Android (GPSLatitude as a
 * number, or as "deg/1,min/1,sec/100").
 */
export function nativeFacts(exif: Record<string, unknown> | null | undefined): PhotoFacts {
  if (!exif || typeof exif !== 'object') return {};
  const facts: PhotoFacts = {};
  const exifDict = (exif['{Exif}'] ?? {}) as Record<string, unknown>;
  for (const key of ['DateTimeOriginal', 'DateTimeDigitized', 'DateTime']) {
    const raw = exif[key] ?? exifDict[key];
    const when = typeof raw === 'string' ? toLocalStamp(raw) : undefined;
    if (when) {
      facts.takenAt = when;
      break;
    }
  }
  const gpsDict = (exif['{GPS}'] ?? {}) as Record<string, unknown>;
  const num = (raw: unknown): number => {
    if (typeof raw === 'number') return raw;
    if (typeof raw !== 'string') return NaN;
    const parts = raw.split(',').map((p) => {
      const [n, d] = p.split('/').map(Number);
      return d ? n / d : n;
    });
    return parts.length === 3 ? parts[0] + parts[1] / 60 + parts[2] / 3600 : Number(raw);
  };
  const sign = (ref: unknown, neg: string) => (typeof ref === 'string' && ref.toUpperCase().startsWith(neg) ? -1 : 1);
  let lat = num(gpsDict.Latitude ?? exif.GPSLatitude);
  let lng = num(gpsDict.Longitude ?? exif.GPSLongitude);
  if (lat > 0) lat *= sign(gpsDict.LatitudeRef ?? exif.GPSLatitudeRef, 'S');
  if (lng > 0) lng *= sign(gpsDict.LongitudeRef ?? exif.GPSLongitudeRef, 'W');
  if (validSpot(lat, lng)) facts.gps = { lat, lng };
  return facts;
}

/** "2024:06:03 14:22:05" → "2024-06-03T14:22". */
export function toLocalStamp(raw: string): string | undefined {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})/.exec(raw.trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi] = m;
  if (Number(y) < 1990 || Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31 || Number(h) > 23 || Number(mi) > 59)
    return undefined;
  return `${y}-${mo}-${d}T${h}:${mi}`;
}

// 0,0 is what some phones write when they had no fix.
const validSpot = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

function ascii(b: Uint8Array, at: number, n: number): string {
  let s = '';
  for (let k = 0; k < n && at + k < b.length; k++) s += String.fromCharCode(b[at + k]);
  return s;
}

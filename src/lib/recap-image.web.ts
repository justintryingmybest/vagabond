/**
 * Draws a trip's shareable recap as a 1080×1920 PNG in the browser, for
 * Instagram and TikTok stories:
 * - story: a full card with route map, stats, photos and the trip link.
 * - sticker: see-through route, title and stats to lay over your own photo.
 */
import { fontFor } from '@/constants/theme';

import { formatMoney } from './costs';
import { dateRange, projectRoute, recapStats, routeStops, type Point } from './recap';
import type { Trip } from './types';

export type RecapKind = 'story' | 'sticker';

export type RecapInput = {
  kind: RecapKind;
  trip: Trip;
  handle: string;
  /** Printed on the image, e.g. tripfork.app/t/lisbon-3f9a. */
  link: string;
  photos: Blob[];
  showCost: boolean;
};

export const recapSupported = typeof document !== 'undefined';

/** The story card fits one row of up to 3 photos, or two rows of up to 6. */
export const MAX_STORY_PHOTOS = 6;

export const W = 1080;
export const H = 1920;
export const INK = '#14142B';
export const PANEL = '#1F1F3D';
export const LINE = '#34345C';
export const MUTED = '#B4B4CF';
export const ACCENT = '#FF6A3D';
export const WHITE = '#F7F6FB';
// Plus Jakarta Sans is registered by the root layout, one family per weight.
const FALLBACK = '"SF Pro Display", -apple-system, system-ui, "Segoe UI", Roboto, sans-serif';

export async function renderRecap(input: RecapInput): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await document.fonts?.ready;
  const photos = await Promise.all(input.photos
      .filter((b) => !b.type.startsWith('video/'))
      .slice(0, MAX_STORY_PHOTOS)
      .map(loadImage));
  if (input.kind === 'story') drawStory(ctx, input, photos.filter(Boolean) as HTMLImageElement[]);
  else drawSticker(ctx, input);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Hand the image to the phone's share sheet (Instagram, TikTok, Messages…), or download it. */
export async function shareImage(blob: Blob, filename: string): Promise<string> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'Shared. In Instagram, add a link sticker and paste your trip link.';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'Share cancelled.';
    }
  }
  saveImage(blob, filename);
  return 'Image saved. Post it from your photos.';
}

export function saveImage(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Story card --------------------------------------------------------------

function drawStory(ctx: CanvasRenderingContext2D, input: RecapInput, photos: HTMLImageElement[]) {
  const { trip } = input;
  const stats = recapStats(trip);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const pad = 64;

  // Who and when.
  ctx.fillStyle = LINE;
  circle(ctx, pad + 44, 120, 44);
  ctx.fill();
  text(ctx, initials(input.handle), pad + 44, 120, { size: 32, weight: 700, color: WHITE, align: 'center', baseline: 'middle' });
  text(ctx, `@${input.handle}`, pad + 110, 108, { size: 36, weight: 600, color: WHITE, baseline: 'middle' });
  text(ctx, dateRange(trip.startDate, trip.endDate), pad + 110, 150, { size: 28, color: MUTED, baseline: 'middle' });
  const pill = 'TRIP COMPLETE';
  ctx.font = font(26, 700);
  const pw = ctx.measureText(pill).width + 48;
  ctx.fillStyle = ACCENT;
  roundRect(ctx, W - pad - pw, 96, pw, 52, 26);
  ctx.fill();
  text(ctx, pill, W - pad - pw / 2, 123, { size: 26, weight: 700, color: INK, align: 'center', baseline: 'middle' });

  // Title, up to two lines.
  const titleLines = wrap(ctx, trip.title, W - 2 * pad, font(92, 800), 2);
  titleLines.forEach((l, i) => text(ctx, l, pad, 300 + i * 100, { size: 92, weight: 800, color: WHITE }));
  const titleBottom = 300 + (titleLines.length - 1) * 100 + 40;

  // Map.
  const mapTop = titleBottom + 30;
  const twoRows = photos.length > 3;
  const mapH = (photos.length ? (twoRows ? 930 : 1120) : 1450) - mapTop;
  ctx.fillStyle = PANEL;
  roundRect(ctx, pad, mapTop, W - 2 * pad, mapH, 36);
  ctx.fill();
  drawRoute(ctx, trip, pad, mapTop, W - 2 * pad, mapH, { line: ACCENT, pin: ACCENT, labels: true });

  // Stats.
  const statsTop = mapTop + mapH + 60;
  const cells: [string, string][] = [
    [String(stats.days), stats.days === 1 ? 'day' : 'days'],
    [String(stats.stops), 'stops'],
    [stats.km.toLocaleString('en-US'), 'km'],
  ];
  if (input.showCost && stats.costPerPersonCents) cells.push([shortMoney(stats.costPerPersonCents, stats.currency), 'per person']);
  else cells.push([trip.destination.split(',')[0], 'destination']);
  const cw = (W - 2 * pad) / cells.length;
  cells.forEach(([big, small], i) => {
    const x = pad + i * cw;
    fitText(ctx, big, x, statsTop + 60, cw - 24, 76, 800, WHITE);
    text(ctx, small, x, statsTop + 110, { size: 28, color: MUTED });
  });

  // Photos.
  if (photos.length) {
    const top = statsTop + 170;
    const gap = 18;
    // 1–3 photos in one row; 4 as 2+2, 5 as 3+2, 6 as 3+3.
    const firstRow = twoRows ? Math.ceil(photos.length / 2) : photos.length;
    const rows = twoRows ? [photos.slice(0, firstRow), photos.slice(firstRow)] : [photos];
    const rowH = twoRows ? (330 + 190 - gap) / 2 : 330;
    rows.forEach((row, r) => {
      const pw2 = (W - 2 * pad - gap * (row.length - 1)) / row.length;
      row.forEach((img, i) => drawCover(ctx, img, pad + i * (pw2 + gap), top + r * (rowH + gap), pw2, rowH, 28));
    });
  }

  // Footer: brand, link, fork button.
  const fy = H - 150;
  ctx.fillStyle = '#26264C';
  ctx.fillRect(pad, fy - 40, W - 2 * pad, 2);
  drawLogo(ctx, pad, fy - 10, 52);
  text(ctx, 'TripFork', pad + 66, fy + 30, { size: 44, weight: 800, color: WHITE });
  fitText(ctx, input.link, pad, fy + 80, 560, 28, 500, MUTED);
  const btn = 'Fork this trip';
  ctx.font = font(34, 700);
  const bw = ctx.measureText(btn).width + 76;
  ctx.fillStyle = WHITE;
  roundRect(ctx, W - pad - bw, fy - 2, bw, 84, 42);
  ctx.fill();
  drawForkIcon(ctx, W - pad - bw + 40, fy + 40, INK);
  text(ctx, btn, W - pad - bw + 62, fy + 41, { size: 34, weight: 700, color: INK, baseline: 'middle' });
}

// Sticker -----------------------------------------------------------------

function drawSticker(ctx: CanvasRenderingContext2D, input: RecapInput) {
  const { trip } = input;
  const stats = recapStats(trip);
  ctx.clearRect(0, 0, W, H);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  const pad = 72;
  const base = H - 220;

  drawRoute(ctx, trip, pad - 20, base - 900, 460, 340, { line: '#FFFFFF', pin: '#FFFFFF', labels: false, width: 10 });
  const lines = wrap(ctx, trip.title, W - 2 * pad, font(84, 800), 2);
  lines.forEach((l, i) => text(ctx, l, pad, base - 470 + i * 92, { size: 84, weight: 800, color: '#FFFFFF' }));

  const cells: [string, string][] = [
    ['DAYS', String(stats.days)],
    ['STOPS', String(stats.stops)],
    ['KM', stats.km.toLocaleString('en-US')],
  ];
  if (input.showCost && stats.costPerPersonCents) cells.push(['PER PERSON', shortMoney(stats.costPerPersonCents, stats.currency)]);
  let x = pad;
  const sy = base - 470 + lines.length * 92 + 40;
  for (const [label, value] of cells) {
    text(ctx, label, x, sy, { size: 28, weight: 700, color: '#FFFFFF' });
    text(ctx, value, x, sy + 76, { size: 68, weight: 800, color: '#FFFFFF' });
    ctx.font = font(68, 800);
    x += Math.max(ctx.measureText(value).width, 150) + 60;
  }

  const fy = sy + 200;
  drawLogo(ctx, pad, fy - 40, 52);
  text(ctx, 'TripFork', pad + 66, fy, { size: 44, weight: 800, color: '#FFFFFF' });
  fitText(ctx, input.link, pad + 296, fy - 2, W - 2 * pad - 296, 30, 600, '#FFFFFF');
  ctx.shadowBlur = 0;
}

// Drawing helpers -----------------------------------------------------------

function drawRoute(
  ctx: CanvasRenderingContext2D,
  trip: Trip,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { line: string; pin: string; labels: boolean; width?: number },
) {
  const stops = routeStops(trip);
  if (!stops.length) return;
  const pts = projectRoute(
    stops.map((s) => s.location),
    w,
    h,
    o.labels ? 110 : 30,
  ).map((p) => ({ x: p.x + x, y: p.y + y }));
  ctx.strokeStyle = o.line;
  ctx.lineWidth = o.width ?? 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.stroke();
  const marks = labelled(pts.length);
  pts.forEach((p, i) => {
    const big = marks.has(i);
    ctx.fillStyle = big ? o.pin : WHITE;
    ctx.strokeStyle = o.labels ? PANEL : 'transparent';
    ctx.lineWidth = 8;
    circle(ctx, p.x, p.y, big ? 18 : 11);
    ctx.fill();
    if (o.labels) ctx.stroke();
  });
  if (!o.labels) return;
  // Name the marked stops, skipping any whose label would sit on one already drawn.
  const placed: { x0: number; x1: number; y: number }[] = [];
  ctx.font = font(30, 600);
  for (const i of marks) {
    const p = pts[i];
    const right = p.x < x + w * 0.62;
    const label = shorten(stops[i].title, 22);
    const lw = ctx.measureText(label).width;
    const x0 = right ? p.x + 34 : p.x - 34 - lw;
    const box = { x0, x1: x0 + lw, y: p.y };
    if (placed.some((b) => Math.abs(b.y - box.y) < 44 && box.x0 < b.x1 + 16 && b.x0 < box.x1 + 16)) continue;
    placed.push(box);
    text(ctx, label, p.x + (right ? 34 : -34), p.y + 2, {
      size: 30,
      weight: 600,
      color: WHITE,
      align: right ? 'left' : 'right',
      baseline: 'middle',
    });
  }
}

/** First, last and a few evenly spaced stops get names, so labels don't pile up. */
function labelled(n: number): Set<number> {
  const out = new Set<number>([0, n - 1]);
  const extra = Math.min(3, n - 2);
  for (let k = 1; k <= extra; k++) out.add(Math.round((k * (n - 1)) / (extra + 1)));
  return out;
}

/** A smooth line through every stop (Catmull-Rom curve as Bézier segments). */
export function smoothPath(ctx: CanvasRenderingContext2D, pts: Point[]) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y,
    );
  }
}

export type CoverSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

function sizeOf(src: CoverSource): [number, number] {
  if (src instanceof HTMLImageElement) return [src.naturalWidth, src.naturalHeight];
  if (src instanceof HTMLVideoElement) return [src.videoWidth, src.videoHeight];
  return [src.width, src.height];
}

/** Draws an image, downscaled photo or video frame to fill the box, cropping the overflow. */
export function drawCover(ctx: CanvasRenderingContext2D, img: CoverSource, x: number, y: number, w: number, h: number, r: number) {
  const [iw, ih] = sizeOf(img);
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

/** Loads a photo shrunk to at most `max` px on its long side, to keep memory low on phones. */
export async function loadPhotoScaled(blob: Blob, max = 1280): Promise<HTMLCanvasElement | null> {
  const img = await loadImage(blob);
  if (!img) return null;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return c;
}

export function drawForkIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const [dx, dy] of [[-9, -12], [9, -12], [0, 14]]) {
    circle(ctx, cx + dx, cy + dy, 4.5);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy - 7);
  ctx.quadraticCurveTo(cx - 9, cy, cx, cy);
  ctx.quadraticCurveTo(cx + 9, cy, cx + 9, cy - 7);
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + 9);
  ctx.stroke();
  ctx.restore();
}

type TextOpts = { size: number; weight?: number; color: string; align?: CanvasTextAlign; baseline?: CanvasTextBaseline };

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, o: TextOpts) {
  ctx.font = font(o.size, o.weight ?? 500);
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'alphabetic';
  ctx.fillText(s, x, y);
}

/** Shrinks the text until it fits `maxW`. */
export function fitText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, weight: number, color: string) {
  let sz = size;
  ctx.font = font(sz, weight);
  while (sz > 14 && ctx.measureText(s).width > maxW) ctx.font = font((sz -= 2), weight);
  text(ctx, s, x, y, { size: sz, weight, color });
}

export function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number, f: string, maxLines: number): string[] {
  ctx.font = f;
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxW || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
}

/** The TripFork app icon (sunset square with the forked route), drawn at x, y. */
export function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const k = size / 1024;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  const g = ctx.createLinearGradient(0, 0, 1024, 1024);
  g.addColorStop(0, '#FF7A45');
  g.addColorStop(1, '#F0386B');
  ctx.fillStyle = g;
  roundRect(ctx, 0, 0, 1024, 1024, 230);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 88;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(512, 812);
  ctx.lineTo(512, 600);
  ctx.bezierCurveTo(512, 470, 336, 460, 336, 318);
  ctx.moveTo(512, 600);
  ctx.bezierCurveTo(512, 470, 688, 460, 688, 318);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  for (const cx of [336, 688]) {
    ctx.beginPath();
    ctx.arc(cx, 262, 92, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const font = (size: number, weight: number) => `${size}px ${fontFor(weight)}, ${FALLBACK}`;

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const initials = (handle: string) => handle.slice(0, 2).toUpperCase();
const shorten = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Whole amounts read better on a card: "$276", "$1.9k". */
function shortMoney(cents: number, currency: string): string {
  if (cents < 100_000) return formatMoney(Math.round(cents / 100) * 100, currency).replace(/\.00$/, '');
  const symbol = formatMoney(0, currency).replace(/[\d.,\s]/g, '');
  return `${symbol}${(cents / 100_000).toFixed(1).replace(/\.0$/, '')}k`;
}

export function loadImage(blob: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

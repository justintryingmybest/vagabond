/**
 * The route video: a 9:16 clip where a dot travels the trip's route stop by
 * stop, cutting to the traveler's photos and video clips at each highlight, then an end card
 * with the fork link. Drawn on a canvas and recorded in the browser, as MP4
 * where the browser can (Safari, recent Chrome), otherwise WebM.
 */
import {
  assignMedia,
  assignMediaToStops,
  clipHold,
  dateRange,
  photoHold,
  projectRoute,
  recapStats,
  routeStops,
  sceneAt,
  videoTimeline,
  type Point,
} from './recap';
import {
  ACCENT,
  H,
  INK,
  LINE,
  MUTED,
  W,
  WHITE,
  circle,
  drawCover,
  drawForkIcon,
  drawLogo,
  fitText,
  font,
  loadPhotoScaled,
  type CoverSource,
  roundRect,
  text,
  wrap,
} from './recap-image.web';
import type { Trip } from './types';

export type VideoInput = {
  trip: Trip;
  handle: string;
  link: string;
  /** Photos and video clips in trip order, spread over the route's stops. */
  photos: Blob[];
  /** Slower, with longer holds, for talking over it in TikTok or Reels. */
  voiceOver: boolean;
  onProgress?: (fraction: number) => void;
  /** The stop id each photo was taken at, when known, so it shows at its own stop. */
  photoStops?: string[];
  /** Longest side to scale photos to. Smaller is quicker to start, for the in-page player. */
  photoMax?: number;
};

export type VideoResult = { blob: Blob; ext: 'mp4' | 'webm'; seconds: number };

/** Photos and clips the route video takes. */
export const MAX_VIDEO_PHOTOS = 15;

export const videoSupported =
  typeof window !== 'undefined' &&
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  'captureStream' in HTMLCanvasElement.prototype;

const OUT_W = 720;
const OUT_H = 1280;
const SCALE = OUT_W / W;

function pickMime(): { mime: string; ext: 'mp4' | 'webm' } | null {
  const options: [string, 'mp4' | 'webm'][] = [
    ['video/mp4;codecs=avc1', 'mp4'],
    ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9', 'webm'],
    ['video/webm', 'webm'],
  ];
  for (const [mime, ext] of options) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  return null;
}

/** Builds the frames for a trip. `draw(t)` paints the frame at t seconds. */
export async function prepareVideo(input: Omit<VideoInput, 'onProgress'>) {
  const { trip } = input;
  const stops = routeStops(trip);
  const loaded = await Promise.all(input.photos.slice(0, MAX_VIDEO_PHOTOS).map((b) => loadMedia(b, input.photoMax)));
  const media = loaded.filter(Boolean) as Media[];
  const mediaStops = input.photoStops?.filter((_, i) => loaded[i]);
  const { highlights: hi, groups } =
    (mediaStops && assignMediaToStops(stops.map((s) => s.id), mediaStops)) ?? assignMedia(stops.length, media.length);
  // Each highlight stays up for the sum of its media: photos hold, clips play.
  const slots = groups.map((g) => {
    let t = 0;
    return g.map((m) => {
      const item = media[m];
      const dur = item.kind === 'clip' ? clipHold(item.el.duration, input.voiceOver) : photoHold(media.length, input.voiceOver);
      const slot = { item, start: t, dur };
      t += dur;
      return slot;
    });
  });
  const holds = slots.map((g) => (g.length ? g.reduce((n, x) => n + x.dur, 0) : photoHold(hi.length, input.voiceOver)));
  const scenes = videoTimeline(holds, input.voiceOver);
  const total = scenes[scenes.length - 1].end;
  const stats = recapStats(trip);
  const dayOf = new Map<string, number>();
  trip.days.forEach((d, i) => d.stops.forEach((s) => dayOf.set(s.id, i)));

  const pts = projectRoute(
    stops.map((s) => s.location),
    W,
    1200,
    170,
  ).map((p) => ({ x: p.x, y: p.y + 300 }));
  const { dense, at } = sampleRoute(pts);

  const draw = (ctx: CanvasRenderingContext2D, t: number) => {
    const scene = sceneAt(scenes, t);
    const p = Math.min(1, Math.max(0, (t - scene.start) / (scene.end - scene.start)));
    const current =
      scene.kind === 'intro' ? 0 : scene.kind === 'travel' ? scene.from : scene.kind === 'stop' ? scene.at : hi.length - 1;
    const stopIdx = hi[current] ?? 0;
    const len =
      scene.kind === 'travel'
        ? lerp(at[hi[scene.from]], at[hi[scene.to]], ease(p))
        : scene.kind === 'outro'
          ? at[at.length - 1]
          : at[stopIdx];

    // Map with the route drawn so far and the moving dot.
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    if (dense.length > 1) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 8;
      ctx.setLineDash([2, 22]);
      strokeUpTo(ctx, dense, Infinity);
      ctx.setLineDash([]);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 14;
      strokeUpTo(ctx, dense, len);
    }
    pts.forEach((pt, i) => {
      const reached = at[i] <= len + 0.5;
      ctx.fillStyle = reached ? ACCENT : LINE;
      circle(ctx, pt.x, pt.y, hi.includes(i) ? 16 : 10);
      ctx.fill();
    });
    const dot = pointAt(dense, len) ?? pts[0];
    if (dot) {
      ctx.fillStyle = 'rgba(255,106,61,0.3)';
      circle(ctx, dot.x, dot.y, 44);
      ctx.fill();
      ctx.fillStyle = WHITE;
      circle(ctx, dot.x, dot.y, 20);
      ctx.fill();
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    // The photo or clip for this moment at this stop, flicking in.
    const stop = stops[stopIdx];
    const slot = scene.kind === 'stop' ? slots[scene.at]?.find((x) => t - scene.start < x.start + x.dur) : undefined;
    syncClips(media, slot?.item, slot ? t - scene.start - slot.start : 0);
    const photo: CoverSource | undefined = slot?.item.el;
    if (photo && slot) {
      const since = t - scene.start - slot.start;
      const q = Math.min(1, since / 0.35);
      ctx.save();
      ctx.globalAlpha = q;
      const z = slot.item.kind === 'clip' ? 1 : 1.08 - 0.08 * ease(Math.min(1, since / 0.6));
      drawCover(ctx, photo, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z, 0);
      const g = ctx.createLinearGradient(0, H * 0.55, 0, H);
      g.addColorStop(0, 'rgba(20,20,43,0)');
      g.addColorStop(1, 'rgba(20,20,43,0.8)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
      ctx.restore();
      ctx.globalAlpha = q;
      miniRoute(ctx, pts, len, W - 230, 210, 170, 230);
      ctx.globalAlpha = 1;
    }

    // Progress bars and where we are.
    const bw = (W - 80 - (hi.length - 1) * 10) / hi.length;
    hi.forEach((_, i) => {
      const done = i < current || (i === current && scene.kind !== 'travel' && scene.kind !== 'intro') || scene.kind === 'outro';
      ctx.fillStyle = done ? '#FFFFFF' : 'rgba(255,255,255,0.3)';
      roundRect(ctx, 40 + i * (bw + 10), 40, bw, 8, 4);
      ctx.fill();
    });
    const head = scene.kind === 'intro';
    text(ctx, head ? dateRange(trip.startDate, trip.endDate) : `Day ${(dayOf.get(stop?.id ?? '') ?? 0) + 1}`, 56, 120, {
      size: 34,
      weight: 600,
      color: photo ? '#FFFFFF' : MUTED,
    });
    // Over a photo, the stop's name sits at the bottom instead.
    if (!photo) fitText(ctx, head ? `@${input.handle}` : (stop?.title ?? ''), 56, 190, W - 112, 64, 800, WHITE);

    if (scene.kind === 'intro') {
      const r = ease(Math.min(1, (t - scene.start) / 0.6));
      ctx.globalAlpha = r;
      const lines = wrap(ctx, trip.title, W - 160, font(104, 800), 3);
      const boxH = lines.length * 112 + 120;
      const top = H - 300 - boxH + (1 - r) * 30;
      ctx.fillStyle = 'rgba(20,20,43,0.78)';
      roundRect(ctx, 40, top, W - 80, boxH, 36);
      ctx.fill();
      lines.forEach((l, i) => text(ctx, l, 80, top + 120 + i * 112, { size: 104, weight: 800, color: WHITE }));
      text(ctx, `${stats.days} days · ${stats.stops} stops`, 80, top + boxH - 40, { size: 36, color: '#DCDCEB' });
      ctx.globalAlpha = 1;
    } else if (scene.kind === 'stop' && photo && stop) {
      const lines = wrap(ctx, stop.title, W - 140, font(76, 800), 2);
      lines.forEach((l, i) => text(ctx, l, 64, H - 290 + i * 86, { size: 76, weight: 800, color: '#FFFFFF' }));
    } else if (scene.kind === 'outro') {
      const r = ease(Math.min(1, (t - scene.start) / 0.5));
      ctx.globalAlpha = r;
      const top = H - 640 + (1 - r) * 30;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, 48, top, W - 96, 420, 40);
      ctx.fill();
      text(ctx, `${stats.days} days · ${stats.stops} stops · ${stats.km.toLocaleString('en-US')} km`, 96, top + 110, {
        size: 52,
        weight: 800,
        color: INK,
      });
      fitText(ctx, trip.title, 96, top + 180, W - 192, 38, 600, '#5D5D78');
      ctx.fillStyle = INK;
      roundRect(ctx, 96, top + 240, W - 192, 120, 60);
      ctx.fill();
      drawForkIcon(ctx, W / 2 - 170, top + 300, WHITE);
      text(ctx, 'Fork this trip', W / 2 - 140, top + 302, { size: 48, weight: 700, color: WHITE, baseline: 'middle' });
      fitText(ctx, input.link, 96, top + 470, W - 192, 36, 600, WHITE);
      ctx.globalAlpha = 1;
    }

    text(ctx, 'TripFork', W - 56, H - 70, { size: 44, weight: 800, color: '#FFFFFF', align: 'right' });
    ctx.font = font(44, 800);
    drawLogo(ctx, W - 56 - ctx.measureText('TripFork').width - 66, H - 110, 52);
  };

  const release = () => media.forEach((m) => m.kind === 'clip' && (m.el.pause(), URL.revokeObjectURL(m.el.src)));
  return { draw, total, release };
}

/**
 * Plays the route video live on a canvas on the page, looping, with no
 * recording step, so it starts as soon as the photos load. Returns controls.
 */
export async function playRouteVideo(canvas: HTMLCanvasElement, input: Omit<VideoInput, 'onProgress'>) {
  await document.fonts?.ready;
  const { draw, total, release } = await prepareVideo(input);
  const ctx = canvas.getContext('2d');
  let raf = 0;
  let offset = 0; // seconds already played when last paused
  let startedAt = 0;
  let playing = false;
  const paint = (t: number) => {
    if (!ctx) return;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    draw(ctx, t);
  };
  const now = () => (playing ? offset + (performance.now() - startedAt) / 1000 : offset);
  const tick = () => {
    // Hold the end card a moment before looping back to the start.
    const t = now() % (total + 1.2);
    paint(Math.min(t, total));
    raf = requestAnimationFrame(tick);
  };
  paint(0);
  return {
    total,
    play() {
      if (playing) return;
      playing = true;
      startedAt = performance.now();
      raf = requestAnimationFrame(tick);
    },
    pause() {
      if (!playing) return;
      offset = now();
      playing = false;
      cancelAnimationFrame(raf);
    },
    get playing() {
      return playing;
    },
    /** Shows one still frame, e.g. the end card for people who prefer less motion. */
    still(t: number) {
      paint(Math.min(t, total));
    },
    stop() {
      playing = false;
      cancelAnimationFrame(raf);
      release();
    },
  };
}

export type RoutePlayer = Awaited<ReturnType<typeof playRouteVideo>>;

/** Records the video in real time (about as long as the video itself). */
export async function renderRouteVideo(input: VideoInput): Promise<VideoResult | null> {
  if (!videoSupported) return null;
  const type = pickMime();
  if (!type) return null;
  const { draw, total, release } = await prepareVideo(input);
  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  draw(ctx, 0);

  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
  rec.start(250);

  await new Promise<void>((resolve) => {
    const t0 = performance.now();
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      draw(ctx, Math.min(t, total));
      input.onProgress?.(Math.min(1, t / total));
      if (t >= total + 0.2) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  await done;
  release();
  return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext, seconds: Math.round(total) };
}

/** Hand the video to the share sheet, or download it. */
export async function shareVideo(result: VideoResult, filename: string): Promise<string> {
  const file = new File([result.blob], filename, { type: result.blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'Shared. Add music or your voice in Instagram or TikTok.';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'Share cancelled.';
    }
  }
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return result.ext === 'mp4' ? 'Video saved.' : 'Video saved as WebM. Safari on iPhone saves MP4, which every app accepts.';
}

// Photos and clips -------------------------------------------------------------

type Media = { kind: 'photo'; el: HTMLCanvasElement } | { kind: 'clip'; el: HTMLVideoElement };

async function loadMedia(blob: Blob, photoMax?: number): Promise<Media | null> {
  if (blob.type.startsWith('video/')) {
    const el = await loadClip(blob);
    return el ? { kind: 'clip', el } : null;
  }
  const el = await loadPhotoScaled(blob, photoMax);
  return el ? { kind: 'photo', el } : null;
}

/** A muted, inline video ready at its first frame, so a cut to it never shows black. */
function loadClip(blob: Blob): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    const fail = () => resolve(null);
    el.onerror = fail;
    el.onloadeddata = () => {
      el.onseeked = () => resolve(el);
      el.currentTime = 0.01;
    };
    setTimeout(() => resolve(el.readyState >= 2 ? el : null), 8000);
    el.src = URL.createObjectURL(blob);
  });
}

/** Plays the clip on screen from `at` seconds in, and pauses every other clip. */
function syncClips(media: Media[], active: Media | undefined, at: number) {
  for (const m of media) {
    if (m.kind !== 'clip') continue;
    const v = m.el;
    if (m !== active) {
      if (!v.paused) v.pause();
      continue;
    }
    if (v.paused) {
      if (Math.abs(v.currentTime - at) > 0.05) v.currentTime = at;
      v.play().catch(() => undefined);
    } else if (Math.abs(v.currentTime - at) > 0.4) {
      v.currentTime = at;
    }
  }
}

// Route geometry --------------------------------------------------------------

/** Samples the smooth route into short straight pieces, and notes how far along each stop is. */
function sampleRoute(pts: Point[]): { dense: { x: number; y: number; d: number }[]; at: number[] } {
  if (pts.length === 0) return { dense: [], at: [] };
  const dense = [{ ...pts[0], d: 0 }];
  const at = [0];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    for (let k = 1; k <= 24; k++) {
      const u = k / 24;
      const v = 1 - u;
      const x = v * v * v * p1.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * p2.x;
      const y = v * v * v * p1.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * p2.y;
      const prev = dense[dense.length - 1];
      dense.push({ x, y, d: prev.d + Math.hypot(x - prev.x, y - prev.y) });
    }
    at.push(dense[dense.length - 1].d);
  }
  return { dense, at };
}

function strokeUpTo(ctx: CanvasRenderingContext2D, dense: { x: number; y: number; d: number }[], len: number) {
  ctx.beginPath();
  ctx.moveTo(dense[0].x, dense[0].y);
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i];
    if (b.d <= len) ctx.lineTo(b.x, b.y);
    else {
      const f = (len - a.d) / (b.d - a.d || 1);
      if (f > 0) ctx.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
      break;
    }
  }
  ctx.stroke();
}

function pointAt(dense: { x: number; y: number; d: number }[], len: number): Point | undefined {
  if (!dense.length) return undefined;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i];
    if (b.d >= len) {
      const f = (len - a.d) / (b.d - a.d || 1);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return dense[dense.length - 1];
}

/** A small route inset over a photo, so viewers keep their place. */
function miniRoute(ctx: CanvasRenderingContext2D, pts: Point[], len: number, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(20,20,43,0.6)';
  roundRect(ctx, x, y, w, h, 24);
  ctx.fill();
  if (pts.length < 2) return;
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const s = Math.min((w - 40) / (maxX - minX || 1), (h - 40) / (maxY - minY || 1));
  const map = (p: Point) => ({
    x: x + w / 2 + (p.x - (minX + maxX) / 2) * s,
    y: y + h / 2 + (p.y - (minY + maxY) / 2) * s,
  });
  const { dense } = sampleRoute(pts.map(map));
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  strokeUpTo(ctx, dense, Infinity);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 6;
  strokeUpTo(ctx, dense, len * s);
  const here = pointAt(dense, len * s);
  if (here) {
    ctx.fillStyle = '#FFFFFF';
    circle(ctx, here.x, here.y, 9);
    ctx.fill();
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
